import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { discoveryRuns, jobs, platformSettings, type JobRow } from '@/db/schema';
import { invalidateSearchCache } from '@/lib/cache';
import { notifyJobClosed, notifySavedJobUpdated, notifySavedSearchMatches, notifyUsersAboutNewJobs } from '@/lib/notifications';
import { JOB_ADAPTERS, getAdapter } from './adapters';
import { isValidHttpUrl } from './normalize';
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

async function upsertJobs(source: string, incoming: NormalizedJob[], runStartedAt: Date): Promise<{ inserted: string[]; updated: number; skipped: number; changedForNotify: Array<{ job: JobRow; changes: string[] }>; seenIds: Set<string> }> {
  const db = await getDb();
  const now = new Date();
  const existingAll = await db
    .select({ id: jobs.id, source: jobs.source, sourceId: jobs.sourceId, fingerprint: jobs.fingerprint, status: jobs.status, title: jobs.title, companyName: jobs.companyName })
    .from(jobs);
  const sameSource = new Map<string, (typeof existingAll)[number]>();
  const fingerprints = new Map<string, (typeof existingAll)[number]>();
  const sourceIdsForFingerprintCheck = new Set<string>();
  for (const row of existingAll) {
    if (row.source === source) sameSource.set(row.sourceId, row);
    // Only live listings block a duplicate. If the first copy closes, another
    // source that still lists the same role can insert it again.
    if (row.status === 'ACTIVE' || row.status === 'PENDING') fingerprints.set(row.fingerprint, row);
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
        isActive: true,
        status: existing.status === 'CLOSED' || existing.status === 'PENDING' ? 'ACTIVE' : existing.status,
        fingerprint: normalized.fingerprint,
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

    const fp = fingerprints.get(normalized.fingerprint);
    if (fp) {
      // Cross-source or re-posted duplicate: keep the first listing, skip this copy.
      skipped += 1;
      continue;
    }

    const insertedRows = await db
      .insert(jobs)
      .values({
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
        isActive: true,
        status: 'ACTIVE',
        fingerprint: normalized.fingerprint,
      })
      .onConflictDoNothing()
      .returning({ id: jobs.id });
    if (insertedRows[0]) {
      insertedIds.push(insertedRows[0].id);
      seenIds.add(insertedRows[0].id);
      fingerprints.set(normalized.fingerprint, {
        id: insertedRows[0].id,
        source: normalized.source,
        sourceId: normalized.sourceId,
        fingerprint: normalized.fingerprint,
        status: 'ACTIVE',
        title: normalized.title,
        companyName: normalized.companyName,
      });
    } else {
      skipped += 1;
    }
  }
  void runStartedAt;
  void sourceIdsForFingerprintCheck;
  return { inserted: insertedIds, updated, skipped, changedForNotify, seenIds };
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
