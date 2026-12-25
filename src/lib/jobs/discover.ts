import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { discoveryRuns, jobs, platformSettings, type JobRow } from '@/db/schema';
import { invalidateSearchCache } from '@/lib/cache';
import { notifyCompanyFollowers, notifyJobClosed, notifySavedJobUpdated, notifySavedSearchMatches, notifyUsersAboutNewJobs } from '@/lib/notifications';
import { JOB_ADAPTERS, getAdapter } from './adapters';
import { isValidHttpUrl } from './normalize';
import { buildDedupeKey, hasSameSourceDuplicates, pickCrossSourcePrimary } from '@/lib/company';
import type { NormalizedJob } from '@/lib/types';

export interface DiscoverySourceResult {
  source: string;
  name: string;
  status: 'SUCCESS' | 'FAILED' | 'SKIPPED';
  fetched: number;
  inserted: number;
  updated: number;
  closed: number;
  skipped: number;
  durationMs: number;
  error?: string | null;
  note?: string;
}

export interface DiscoverySummary {
  startedAt: string;
  finishedAt: string;
  inserted: number;
  updated: number;
  closed: number;
  skipped: number;
  results: DiscoverySourceResult[];
}

type DbGlobal = typeof globalThis & { __jobvantaDiscoveryPromise?: Promise<DiscoverySummary> };
const g = globalThis as DbGlobal;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

type ExistingJob = {
  id: string;
  source: string;
  sourceId: string;
  fingerprint: string;
  status: string;
  title: string;
  companyName: string;
  location: string;
  dedupeKey: string;
};

async function upsertJobs(source: string, incoming: NormalizedJob[], runStartedAt: Date): Promise<{ inserted: string[]; updated: number; skipped: number; changedForNotify: Array<{ job: JobRow; changes: string[] }>; seenIds: Set<string> }> {
  const db = await getDb();
  const now = new Date();
  const existingAll = await db
    .select({
      id: jobs.id,
      source: jobs.source,
      sourceId: jobs.sourceId,
      fingerprint: jobs.fingerprint,
      status: jobs.status,
      title: jobs.title,
      companyName: jobs.companyName,
      location: jobs.location,
      dedupeKey: jobs.dedupeKey,
    })
    .from(jobs);
  const sameSource = new Map<string, ExistingJob>();
  const fingerprints = new Map<string, ExistingJob>();
  const primaryByDedupe = new Map<string, ExistingJob[]>();
  for (const rawRow of existingAll) {
    const key = buildDedupeKey(rawRow.companyName, rawRow.title, rawRow.location);
    const row: ExistingJob = { ...rawRow, dedupeKey: rawRow.dedupeKey || key };
    if (row.source === source) sameSource.set(row.sourceId, row);
    // Only live listings block a duplicate.
    if (row.status === 'ACTIVE' || row.status === 'PENDING') {
      fingerprints.set(row.fingerprint, row);
      const list = primaryByDedupe.get(key) ?? [];
      list.push(row);
      primaryByDedupe.set(key, list);
    }
  }

  const insertedIds: string[] = [];
  const seenIds = new Set<string>();
  const changedForNotify: Array<{ job: JobRow; changes: string[] }> = [];
  let updated = 0;
  let skipped = 0;

  for (const raw of incoming) {
    if (!isValidHttpUrl(raw.sourceUrl) || !isValidHttpUrl(raw.applicationUrl)) {
      skipped += 1;
      continue;
    }
    const normalized: NormalizedJob = {
      ...raw,
      title: raw.title.trim().slice(0, 180),
      companyName: raw.companyName.trim().slice(0, 160),
      description: raw.description.slice(0, 14000),
      location: (raw.location || 'Location not specified').slice(0, 200),
    };
    const dedupeKey = normalized.dedupeKey || buildDedupeKey(normalized.companyName, normalized.title, normalized.location);
    const existing = sameSource.get(normalized.sourceId);
    if (existing) {
      if (existing.status === 'REMOVED') {
        skipped += 1;
        continue;
      }
      const newValues = {
        sourceName: normalized.sourceName,
        sourceUrl: normalized.sourceUrl,
        applicationUrl: normalized.applicationUrl,
        title: normalized.title,
        companyName: normalized.companyName,
        description: normalized.description,
        location: normalized.location,
        isRemote: normalized.isRemote,
        workplaceType: normalized.workplaceType,
        remoteScope: normalized.remoteScope ?? 'UNKNOWN',
        employmentType: normalized.employmentType,
        experienceLevel: normalized.experienceLevel,
        educationRequirement: normalized.educationRequirement,
        minYears: normalized.minYears,
        salaryMin: normalized.salaryMin ?? null,
        salaryMax: normalized.salaryMax ?? null,
        salaryCurrency: normalized.salaryCurrency ?? null,
        salaryPeriod: normalized.salaryPeriod ?? null,
        salaryRaw: normalized.salaryRaw ?? null,
        salaryAnnualUsdMin: normalized.salaryAnnualUsdMin ?? null,
        salaryAnnualUsdMax: normalized.salaryAnnualUsdMax ?? null,
        skillsRequired: normalized.skillsRequired,
        skillsPreferred: normalized.skillsPreferred,
        requirements: normalized.requirements,
        benefits: normalized.benefits,
        industry: normalized.industry,
        category: normalized.category,
        tags: normalized.tags,
        postedAt: normalized.postedAt ?? null,
        expiresAt: normalized.expiresAt ?? null,
        lastSeenAt: now,
        lastCheckedAt: now,
        // Duplicate copies stay hidden until reconcileDuplicates links or promotes them.
        isActive: existing.status !== 'DUPLICATE',
        status: existing.status === 'CLOSED' || existing.status === 'PENDING' ? 'ACTIVE' : existing.status,
        fingerprint: normalized.fingerprint,
        dedupeKey,
        updatedAt: now,
      };
      const previous = await db.select().from(jobs).where(eq(jobs.id, existing.id)).limit(1);
      const old = previous[0];
      const changes: string[] = [];
      if (old) {
        if (old.title !== normalized.title) changes.push('title');
        if (old.location !== normalized.location) changes.push('location');
        if ((old.salaryMin ?? null) !== (normalized.salaryMin ?? null) || (old.salaryMax ?? null) !== (normalized.salaryMax ?? null)) changes.push('pay range');
        if (old.workplaceType !== normalized.workplaceType) changes.push('work arrangement');
      }
      const updatedRows = await db.update(jobs).set(newValues).where(eq(jobs.id, existing.id)).returning();
      if (updatedRows[0] && changes.length > 0) changedForNotify.push({ job: updatedRows[0], changes });
      updated += 1;
      continue;
    }

    // Find a live listing from another source that represents this role. A
    // matching dedupe key catches cross-source copies (Remote OK + Himalayas +
    // company site). Two listings from the same source are separate postings,
    // even when the company, title, and location are the same.
    const keyPrimary = pickCrossSourcePrimary(primaryByDedupe.get(dedupeKey) ?? [], normalized.source);
    const fpMatch = fingerprints.get(normalized.fingerprint);
    const fpPrimary = fpMatch && fpMatch.source !== normalized.source ? fpMatch : null;
    const primary = keyPrimary ?? fpPrimary;
    const baseValues = {
      source: normalized.source,
      sourceId: normalized.sourceId,
      sourceName: normalized.sourceName,
      sourceUrl: normalized.sourceUrl,
      applicationUrl: normalized.applicationUrl,
      title: normalized.title,
      companyName: normalized.companyName,
      companyLogo: normalized.companyLogo ?? null,
      description: normalized.description,
      location: normalized.location,
      isRemote: normalized.isRemote,
      workplaceType: normalized.workplaceType,
      remoteScope: normalized.remoteScope ?? 'UNKNOWN',
      employmentType: normalized.employmentType,
      experienceLevel: normalized.experienceLevel,
      educationRequirement: normalized.educationRequirement,
      minYears: normalized.minYears,
      salaryMin: normalized.salaryMin ?? null,
      salaryMax: normalized.salaryMax ?? null,
      salaryCurrency: normalized.salaryCurrency ?? null,
      salaryPeriod: normalized.salaryPeriod ?? null,
      salaryRaw: normalized.salaryRaw ?? null,
      salaryAnnualUsdMin: normalized.salaryAnnualUsdMin ?? null,
      salaryAnnualUsdMax: normalized.salaryAnnualUsdMax ?? null,
      skillsRequired: normalized.skillsRequired,
      skillsPreferred: normalized.skillsPreferred,
      requirements: normalized.requirements,
      benefits: normalized.benefits,
      industry: normalized.industry,
      category: normalized.category,
      tags: normalized.tags,
      postedAt: normalized.postedAt ?? null,
      expiresAt: normalized.expiresAt ?? null,
      discoveredAt: now,
      lastSeenAt: now,
      lastCheckedAt: now,
      fingerprint: normalized.fingerprint,
      dedupeKey,
    };
    if (primary) {
      // Cross-source copy: store it hidden and linked to the primary listing.
      await db
        .insert(jobs)
        .values({ ...baseValues, isActive: false, status: 'DUPLICATE', duplicateOfId: primary.id })
        .onConflictDoNothing();
      skipped += 1;
      continue;
    }

    const insertedRows = await db
      .insert(jobs)
      .values({ ...baseValues, isActive: true, status: 'ACTIVE', duplicateOfId: null })
      .onConflictDoNothing()
      .returning({ id: jobs.id });
    if (insertedRows[0]) {
      insertedIds.push(insertedRows[0].id);
      seenIds.add(insertedRows[0].id);
      const insertedRow: ExistingJob = {
        id: insertedRows[0].id,
        source: normalized.source,
        sourceId: normalized.sourceId,
        fingerprint: normalized.fingerprint,
        status: 'ACTIVE',
        title: normalized.title,
        companyName: normalized.companyName,
        location: normalized.location,
        dedupeKey,
      };
      fingerprints.set(normalized.fingerprint, insertedRow);
      const list = primaryByDedupe.get(dedupeKey) ?? [];
      list.push(insertedRow);
      primaryByDedupe.set(dedupeKey, list);
    } else {
      skipped += 1;
    }
  }
  void runStartedAt;
  return { inserted: insertedIds, updated, skipped, changedForNotify, seenIds };
}

interface ReconcileRow {
  id: string;
  source: string;
  title: string;
  companyName: string;
  location: string;
  status: string;
  isActive: boolean;
  dedupeKey: string;
  duplicateOfId: string | null;
  lastSeenAt: Date;
  discoveredAt: Date;
  employerId: string | null;
  salaryAnnualUsdMax: number | null;
  descLen: number;
}

function pickPrimary(rows: ReconcileRow[]): ReconcileRow {
  const score = (row: ReconcileRow) =>
    (row.employerId ? 8 : 0) + (row.salaryAnnualUsdMax ? 4 : 0) + (row.descLen > 400 ? 2 : 0) + (row.status === 'ACTIVE' ? 1 : 0);
  return [...rows].sort((a, b) => score(b) - score(a) || a.discoveredAt.getTime() - b.discoveredAt.getTime() || a.id.localeCompare(b.id))[0]!;
}

/**
 * Collapse cross-source copies into one visible listing. Active duplicates are
 * hidden and linked to the best copy. If a primary listing closes while another
 * source still lists the role, a recently seen copy becomes the visible listing.
 */
async function reconcileDuplicates(): Promise<{ demoted: number; promotedIds: string[] }> {
  const db = await getDb();
  const now = new Date();
  const rows = await db.select({
    id: jobs.id,
    source: jobs.source,
    title: jobs.title,
    companyName: jobs.companyName,
    location: jobs.location,
    status: jobs.status,
    isActive: jobs.isActive,
    dedupeKey: jobs.dedupeKey,
    duplicateOfId: jobs.duplicateOfId,
    lastSeenAt: jobs.lastSeenAt,
    discoveredAt: jobs.discoveredAt,
    employerId: jobs.employerId,
    salaryAnnualUsdMax: jobs.salaryAnnualUsdMax,
    descLen: sql<number>`length(${jobs.description})`,
  }).from(jobs);
  const groups = new Map<string, ReconcileRow[]>();
  for (const row of rows) {
    const key = buildDedupeKey(row.companyName, row.title, row.location);
    if (row.dedupeKey !== key) {
      await db.update(jobs).set({ dedupeKey: key }).where(eq(jobs.id, row.id));
    }
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  const recentCutoff = now.getTime() - 7 * 86400000;
  let demoted = 0;
  const promotedIds: string[] = [];
  for (const list of groups.values()) {
    const active = list.filter((r) => r.status === 'ACTIVE');
    const liveDuplicates = list.filter((r) => r.status === 'DUPLICATE' && r.lastSeenAt.getTime() >= recentCutoff);
    // One source can post two different roles with the same title and location.
    // Keep every listing in that key group apart instead of hiding a real role.
    if (hasSameSourceDuplicates(active.map((r) => r.source))) continue;
    let primary: ReconcileRow | null = null;
    if (active.length > 0) {
      primary = pickPrimary(active);
      for (const row of active) {
        if (row.id === primary.id) continue;
        await db.update(jobs).set({ status: 'DUPLICATE', isActive: false, duplicateOfId: primary.id, updatedAt: now }).where(eq(jobs.id, row.id));
        demoted += 1;
      }
    } else if (liveDuplicates.length > 0) {
      primary = pickPrimary(liveDuplicates);
      await db.update(jobs).set({ status: 'ACTIVE', isActive: true, duplicateOfId: null, updatedAt: now }).where(eq(jobs.id, primary.id));
      promotedIds.push(primary.id);
      for (const row of liveDuplicates) {
        if (row.id === primary.id) continue;
        await db.update(jobs).set({ status: 'DUPLICATE', isActive: false, duplicateOfId: primary.id, updatedAt: now }).where(eq(jobs.id, row.id));
        demoted += 1;
      }
    }
    if (!primary) continue;
    for (const row of list) {
      if (row.id === primary.id) continue;
      if (row.status === 'DUPLICATE' && (row.duplicateOfId !== primary.id || row.isActive)) {
        await db.update(jobs).set({ duplicateOfId: primary.id, isActive: false }).where(eq(jobs.id, row.id));
      }
    }
  }
  return { demoted, promotedIds };
}

async function closeMissingJobs(source: string, runStartedAt: Date): Promise<number> {
  const db = await getDb();
  const closedRows = await db
    .update(jobs)
    .set({ status: 'CLOSED', isActive: false, lastCheckedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(jobs.source, source), eq(jobs.status, 'ACTIVE'), lt(jobs.lastSeenAt, runStartedAt)))
    .returning({ id: jobs.id, title: jobs.title, companyName: jobs.companyName });
  for (const job of closedRows) await notifyJobClosed(job);
  return closedRows.length;
}

async function closeExpiredJobs(): Promise<number> {
  const db = await getDb();
  const now = new Date();
  const closedRows = await db
    .update(jobs)
    .set({ status: 'CLOSED', isActive: false, lastCheckedAt: now, updatedAt: now })
    .where(and(eq(jobs.status, 'ACTIVE'), sql`${jobs.expiresAt} is not null and ${jobs.expiresAt} < now()`))
    .returning({ id: jobs.id, title: jobs.title, companyName: jobs.companyName });
  for (const job of closedRows) await notifyJobClosed(job);
  return closedRows.length;
}

async function executeDiscovery(sourceFilter: string, trigger: string): Promise<DiscoverySummary> {
  const db = await getDb();
  const startedAt = new Date();
  const adapters = sourceFilter === 'all'
    ? JOB_ADAPTERS
    : sourceFilter.split(',').map((s) => getAdapter(s.trim())).filter((a): a is NonNullable<ReturnType<typeof getAdapter>> => Boolean(a));

  const disabledRow = await db.select().from(platformSettings).where(eq(platformSettings.key, 'discovery.disabledSources')).limit(1);
  const disabledVal = disabledRow[0]?.value as { sources?: unknown } | undefined;
  const disabledSources: string[] = Array.isArray(disabledVal?.sources) ? (disabledVal!.sources as unknown[]).filter((s): s is string => typeof s === 'string') : [];

  const results: DiscoverySourceResult[] = [];
  const allNewJobIds: string[] = [];
  let totalInserted = 0;
  let totalUpdated = 0;
  let totalClosed = 0;
  let totalSkipped = 0;
  const limit = Math.max(5, Math.min(200, Number(process.env.MAX_JOBS_PER_SOURCE || 80)));

  for (const adapter of adapters) {
    if (disabledSources.includes(adapter.id)) {
      results.push({ source: adapter.id, name: adapter.name, status: 'SKIPPED', fetched: 0, inserted: 0, updated: 0, closed: 0, skipped: 0, durationMs: 0, error: 'Disabled by administrator in Integrations.' });
      continue;
    }
    const runStarted = new Date();
    const runInserted = await db
      .insert(discoveryRuns)
      .values({ source: adapter.id, trigger, status: 'RUNNING', startedAt: runStarted })
      .returning({ id: discoveryRuns.id });
    const runId = runInserted[0]!.id;

    if (!adapter.isConfigured()) {
      const error = `Missing credentials: ${adapter.requiredEnv.join(', ')}`;
      await db.update(discoveryRuns).set({ status: 'SKIPPED', error, finishedAt: new Date(), durationMs: 0, startedAt: runStarted }).where(eq(discoveryRuns.id, runId));
      results.push({ source: adapter.id, name: adapter.name, status: 'SKIPPED', fetched: 0, inserted: 0, updated: 0, closed: 0, skipped: 0, durationMs: 0, error });
      continue;
    }

    try {
      const fetched = await adapter.fetchJobs({ limit });
      const up = await upsertJobs(adapter.id, fetched.jobs, runStarted);
      let closed = 0;
      if (fetched.complete) closed = await closeMissingJobs(adapter.id, runStarted);
      for (const item of up.changedForNotify) await notifySavedJobUpdated(item.job, item.changes);
      allNewJobIds.push(...up.inserted);
      const durationMs = Date.now() - runStarted.getTime();
      await db
        .update(discoveryRuns)
        .set({
          status: 'SUCCESS',
          fetched: fetched.jobs.length,
          inserted: up.inserted.length,
          updated: up.updated,
          closed,
          skipped: up.skipped,
          error: fetched.note || null,
          finishedAt: new Date(),
          durationMs,
        })
        .where(eq(discoveryRuns.id, runId));
      results.push({
        source: adapter.id,
        name: adapter.name,
        status: 'SUCCESS',
        fetched: fetched.jobs.length,
        inserted: up.inserted.length,
        updated: up.updated,
        closed,
        skipped: up.skipped,
        durationMs,
        note: fetched.note,
      });
      totalInserted += up.inserted.length;
      totalUpdated += up.updated;
      totalClosed += closed;
      totalSkipped += up.skipped;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Discovery failed for ${adapter.id}:`, message);
      const durationMs = Date.now() - runStarted.getTime();
      await db
        .update(discoveryRuns)
        .set({ status: 'FAILED', error: message.slice(0, 900), finishedAt: new Date(), durationMs })
        .where(eq(discoveryRuns.id, runId));
      results.push({ source: adapter.id, name: adapter.name, status: 'FAILED', fetched: 0, inserted: 0, updated: 0, closed: 0, skipped: 0, durationMs, error: message });
    }
  }

  try {
    await reconcileDuplicates();
  } catch (error) {
    console.error('Duplicate reconciliation failed', error);
  }

  totalClosed += await closeExpiredJobs();

  if (allNewJobIds.length > 0) {
    try {
      await notifyUsersAboutNewJobs(allNewJobIds);
    } catch (error) {
      console.error('New-job notifications failed', error);
    }
    try {
      await notifySavedSearchMatches(allNewJobIds);
    } catch (error) {
      console.error('Saved-search notifications failed', error);
    }
    try {
      await notifyCompanyFollowers(allNewJobIds);
    } catch (error) {
      console.error('Company-follower notifications failed', error);
    }
  }

  invalidateSearchCache();
  return {
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    inserted: totalInserted,
    updated: totalUpdated,
    closed: totalClosed,
    skipped: totalSkipped,
    results,
  };
}

/** Run job discovery now. A single in-process run is shared by simultaneous callers. */
export async function runDiscovery(options?: { source?: string; trigger?: string }): Promise<DiscoverySummary> {
  if (g.__jobvantaDiscoveryPromise) return g.__jobvantaDiscoveryPromise;
  const source = options?.source?.trim() || 'all';
  const trigger = options?.trigger || 'manual';
  g.__jobvantaDiscoveryPromise = executeDiscovery(source, trigger).finally(() => {
    g.__jobvantaDiscoveryPromise = undefined;
  });
  return g.__jobvantaDiscoveryPromise;
}

export async function getDiscoveryOverview() {
  const db = await getDb();
  const recentRuns = await db.select().from(discoveryRuns).orderBy(desc(discoveryRuns.startedAt)).limit(30);
  const counts = await db
    .select({ source: jobs.source, sourceName: jobs.sourceName, total: sql<number>`count(*)::int`, active: sql<number>`sum(case when ${jobs.status} = 'ACTIVE' then 1 else 0 end)::int`, latest: sql<string>`max(${jobs.discoveredAt})` })
    .from(jobs)
    .groupBy(jobs.source, jobs.sourceName);
  const lastBySource = new Map<string, (typeof recentRuns)[number]>();
  for (const run of recentRuns) {
    if (!lastBySource.has(run.source)) lastBySource.set(run.source, run);
  }
  return { recentRuns, counts, lastBySource };
}

export { JOB_ADAPTERS };
