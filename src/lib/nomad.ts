import { and, desc, eq, gte, inArray, or, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import { discoveryRuns, jobs } from '@/db/schema';
import { cacheGet, cacheSet } from '@/lib/cache';
import { COUNTRY_OPTIONS, parseJobQuery } from '@/lib/jobs/search';
import { jobRowsToRecords } from '@/lib/jobs/convert';
import { isProfileMatchable, scoreJob } from '@/lib/jobs/match';
import { canonicalSkill } from '@/lib/jobs/taxonomy';
import { isRemoteScope } from './remote-prefs';
import {
  NOMAD_DEFAULT_LIMIT,
  NOMAD_MAX_LIMIT,
  companySlug,
  isNomadCategory,
  nomadCategoryDefaults,
  type NomadCategoryId,
  type NomadFilters,
  type NomadOverview,
  type NomadSkillGap,
  type NomadSourceHealth,
  type NomadWeeklySummary,
} from './nomad-shared';
import type { JobWithMatch, PublicUser, RemoteScope, UserProfile } from './types';

export {
  NOMAD_CATEGORY_IDS,
  NOMAD_DEFAULT_LIMIT,
  NOMAD_HIGH_PAY_MIN,
  NOMAD_MAX_LIMIT,
  applyNomadCategory,
  buildNomadSearchParams,
  companyKey,
  companySlug,
  isNomadCategory,
  nomadAlertName,
  nomadCategoryDefaults,
  nomadQueryString,
  nomadSavedSearchParams,
} from './nomad-shared';
export type { NomadCategoryId, NomadFilters, NomadOverview, NomadSkillGap, NomadSourceHealth, NomadWeeklySummary } from './nomad-shared';

function activeWhere(): SQL {
  return and(eq(jobs.status, 'ACTIVE'), eq(jobs.isActive, true))!;
}

function remoteWhere(): SQL {
  return or(eq(jobs.isRemote, true), eq(jobs.workplaceType, 'REMOTE'))!;
}

function addMatch(job: ReturnType<typeof jobRowsToRecords>[number], profile: UserProfile | null): JobWithMatch {
  if (!profile) return { ...job };
  return { ...job, match: scoreJob(profile, job) };
}

/**
 * Read Nomad Center filters from a URL. Reuses the job-search validation, then
 * applies the category preset unless the URL explicitly overrides a filter.
 * The workplace is never read from the URL: the Nomad Center is remote-only.
 */
export function nomadFiltersFromQuery(sp: URLSearchParams): NomadFilters {
  const parsed = parseJobQuery(sp);
  const rawCategory = sp.get('category');
  const category: NomadCategoryId = isNomadCategory(rawCategory) ? rawCategory : 'all';
  const defaults = nomadCategoryDefaults(category);
  const has = (key: string) => sp.has(key) && (sp.get(key) ?? '').trim() !== '';
  const rawScope = sp.get('scope') || '';
  const scope: '' | RemoteScope = isRemoteScope(rawScope) ? rawScope : '';
  const countryRaw = (parsed.country || '').trim().toLowerCase();
  const country = COUNTRY_OPTIONS.some((c) => c.value === countryRaw) ? countryRaw : '';
  const currencyRaw = (parsed.currency || '').trim().toUpperCase();
  return {
    category,
    q: parsed.q ?? '',
    location: parsed.location ?? '',
    company: (parsed.company ?? '').trim().slice(0, 100),
    scope,
    country,
    currency: /^[A-Z]{3}$/.test(currencyRaw) ? currencyRaw : '',
    workFrom: parsed.workFrom ?? '',
    timeZone: parsed.timeZone ?? '',
    employmentTypes: has('type') ? parsed.employmentTypes ?? [] : defaults.employmentTypes,
    experienceLevels: has('level') ? parsed.experienceLevels ?? [] : defaults.experienceLevels,
    education: has('education') ? parsed.education ?? [] : defaults.education,
    minSalaryAnnual: has('minSalary') || has('minHourly') ? parsed.minSalaryAnnual ?? null : defaults.minSalaryAnnual,
    postedDays: parsed.postedDays ?? null,
    sort: has('sort') ? parsed.sort ?? 'recent' : defaults.sort,
    page: Math.max(1, parsed.page ?? 1),
    limit: Math.max(1, Math.min(NOMAD_MAX_LIMIT, parsed.limit ?? NOMAD_DEFAULT_LIMIT)),
  };
}

function median(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return Math.round(value);
}

function topEntries(map: Map<string, number>, limit: number, minCount = 1): Array<{ name: string; count: number }> {
  return Array.from(map.entries())
    .filter(([, count]) => count >= minCount)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

/**
 * Live stats about remote listings only. Every number comes from active jobs
 * that the source marked remote; nothing is estimated or extrapolated.
 */
export async function getNomadOverview(): Promise<NomadOverview> {
  const cached = await cacheGet<NomadOverview>('nomad:overview');
  if (cached) return cached;
  const db = await getDb();
  const active = activeWhere();
  const remote = remoteWhere();
  const [totalRows, remoteCountRows, rows, recentRuns] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(jobs).where(active),
    db.select({ count: sql<number>`count(*)::int` }).from(jobs).where(and(active, remote)),
    db
      .select({
        companyName: jobs.companyName,
        source: jobs.source,
        sourceName: jobs.sourceName,
        skillsRequired: jobs.skillsRequired,
        salaryAnnualUsdMin: jobs.salaryAnnualUsdMin,
        salaryAnnualUsdMax: jobs.salaryAnnualUsdMax,
        salaryCurrency: jobs.salaryCurrency,
        remoteScope: jobs.remoteScope,
        discoveredAt: jobs.discoveredAt,
        lastCheckedAt: jobs.lastCheckedAt,
      })
      .from(jobs)
      .where(and(active, remote))
      .limit(2000),
    db
      .select({
        source: discoveryRuns.source,
        status: discoveryRuns.status,
        trigger: discoveryRuns.trigger,
        error: discoveryRuns.error,
        startedAt: discoveryRuns.startedAt,
        finishedAt: discoveryRuns.finishedAt,
      })
      .from(discoveryRuns)
      .orderBy(desc(discoveryRuns.startedAt))
      .limit(400),
  ]);

  const now = Date.now();
  const weekAgo = now - 7 * 86400000;
  const dayAgo = now - 86400000;
  const totalActive = totalRows[0]?.count ?? 0;
  const remoteActive = remoteCountRows[0]?.count ?? 0;
  const remoteSharePct = totalActive > 0 ? Math.round((remoteActive / totalActive) * 100) : 0;
  let newThisWeek = 0;
  let newToday = 0;
  let lastUpdatedMs = 0;

  const mins: number[] = [];
  const maxs: number[] = [];
  let withPay = 0;
  const companyCounts = new Map<string, number>();
  const skillCounts = new Map<string, number>();
  const sourceCounts = new Map<string, { source: string; name: string; count: number }>();
  const currencyCounts = new Map<string, number>();
  const scopeCounts: Record<RemoteScope, number> = { WORLDWIDE: 0, REGION: 0, COUNTRY: 0, UNKNOWN: 0 };

  for (const row of rows) {
    const discoveredMs = row.discoveredAt.getTime();
    if (discoveredMs >= weekAgo) newThisWeek += 1;
    if (discoveredMs >= dayAgo) newToday += 1;
    if (row.lastCheckedAt.getTime() > lastUpdatedMs) lastUpdatedMs = row.lastCheckedAt.getTime();

    const min = row.salaryAnnualUsdMin ?? null;
    const max = row.salaryAnnualUsdMax ?? min;
    if (min != null && min > 0) mins.push(min);
    if (max != null && max > 0) maxs.push(max);
    if ((min != null && min > 0) || (max != null && max > 0)) withPay += 1;

    const currency = (row.salaryCurrency || '').trim().toUpperCase();
    if (currency && /^[A-Z]{3}$/.test(currency)) currencyCounts.set(currency, (currencyCounts.get(currency) ?? 0) + 1);

    const scope: RemoteScope = (row.remoteScope as RemoteScope) || 'UNKNOWN';
    if (scope in scopeCounts) scopeCounts[scope] += 1;
    else scopeCounts.UNKNOWN += 1;

    const company = (row.companyName || '').trim();
    if (company) companyCounts.set(company, (companyCounts.get(company) ?? 0) + 1);

    const seenSkills = new Set<string>();
    for (const raw of row.skillsRequired ?? []) {
      const skill = canonicalSkill(String(raw));
      const key = skill.toLowerCase();
      if (!skill || seenSkills.has(key)) continue;
      seenSkills.add(key);
      skillCounts.set(skill, (skillCounts.get(skill) ?? 0) + 1);
    }

    const existingSource = sourceCounts.get(row.source) ?? { source: row.source, name: row.sourceName || row.source, count: 0 };
    existingSource.count += 1;
    sourceCounts.set(row.source, existingSource);
  }

  mins.sort((a, b) => a - b);
  maxs.sort((a, b) => a - b);

  const lastRunBySource = new Map<string, (typeof recentRuns)[number]>();
  let lastSyncMs = 0;
  for (const run of recentRuns) {
    if (!lastRunBySource.has(run.source)) lastRunBySource.set(run.source, run);
    if (run.status === 'SUCCESS' && run.finishedAt && run.finishedAt.getTime() > lastSyncMs) lastSyncMs = run.finishedAt.getTime();
  }
  const intervalMin = Math.min(1440, Math.max(5, Number(process.env.AUTO_UPDATE_INTERVAL_MINUTES) || 20));
  const staleMs = Math.max(36 * 3600000, intervalMin * 3 * 60000);

  const sortedSources = Array.from(sourceCounts.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const sourceHealth: NomadSourceHealth[] = sortedSources.slice(0, 10).map((s) => {
    const run = lastRunBySource.get(s.source);
    const lastRunAt = run?.startedAt ? run.startedAt.toISOString() : null;
    const lastStatus = run?.status ?? null;
    const stale = !lastRunAt || now - new Date(lastRunAt).getTime() > staleMs || lastStatus === 'FAILED';
    return {
      source: s.source,
      name: s.name,
      count: s.count,
      lastRunAt,
      lastStatus,
      lastError: run?.error ? run.error.slice(0, 180) : null,
      stale,
    };
  });

  const overview: NomadOverview = {
    totalActive,
    remoteActive,
    remoteSharePct,
    newThisWeek,
    newToday,
    lastUpdatedAt: lastUpdatedMs > 0 ? new Date(lastUpdatedMs).toISOString() : null,
    lastSyncAt: lastSyncMs > 0 ? new Date(lastSyncMs).toISOString() : null,
    sourceHealth,
    withPay,
    medianMin: median(mins),
    medianMax: median(maxs),
    topCompanies: topEntries(companyCounts, 10),
    topSkills: topEntries(skillCounts, 10, 2).map((s) => ({ skill: s.name, count: s.count })),
    topSources: sortedSources.slice(0, 8).map((s) => ({ source: s.source, name: s.name, count: s.count })),
    topCurrencies: Array.from(currencyCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 12)
      .map(([currency, count]) => ({ currency, count })),
    scopeCounts,
    generatedAt: new Date().toISOString(),
  };

  await cacheSet('nomad:overview', overview, 300);
  return overview;
}

/**
 * Compare the user's real profile skills with the most requested skills in
 * remote listings. It never invents skills or scores.
 */
export function buildNomadSkillGap(profile: UserProfile, topSkills: Array<{ skill: string; count: number }>): NomadSkillGap {
  const userSkills = new Set(
    [...profile.skills, ...profile.technicalSkills, ...profile.professionalSkills, ...profile.transferableSkills]
      .map((s) => canonicalSkill(s).toLowerCase())
      .filter(Boolean),
  );
  const matched: Array<{ skill: string; count: number }> = [];
  const missing: Array<{ skill: string; count: number }> = [];
  for (const item of topSkills) {
    const key = canonicalSkill(item.skill).toLowerCase();
    if (userSkills.has(key)) matched.push(item);
    else missing.push(item);
  }
  const total = topSkills.length;
  const covered = matched.length;
  return {
    hasSkills: userSkills.size > 0,
    total,
    covered,
    coveragePct: total > 0 ? Math.round((covered / total) * 100) : 0,
    matched,
    missing,
  };
}

export interface NomadCompanyPageData {
  name: string;
  slug: string;
  companyNames: string[];
  jobs: JobWithMatch[];
  remoteCount: number;
  withPay: number;
  medianMin: number | null;
  medianMax: number | null;
  scopeCounts: Record<RemoteScope, number>;
  sources: Array<{ source: string; name: string; count: number }>;
  topSkills: Array<{ skill: string; count: number }>;
  newestAt: string | null;
}

/** Public remote company page built only from active remote listings. */
export async function getNomadCompanyPage(slugRaw: string, user?: PublicUser | null, options?: { limit?: number }): Promise<NomadCompanyPageData | null> {
  let slug = '';
  try {
    slug = decodeURIComponent(slugRaw).trim().toLowerCase();
  } catch {
    return null;
  }
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;

  const db = await getDb();
  const active = activeWhere();
  const remote = remoteWhere();
  const nameRows = await db
    .select({ companyName: jobs.companyName })
    .from(jobs)
    .where(and(active, remote))
    .groupBy(jobs.companyName);
  const matched = nameRows.map((row) => row.companyName).filter((name) => companySlug(name) === slug);
  if (matched.length === 0) return null;

  const rows = await db
    .select()
    .from(jobs)
    .where(and(active, remote, inArray(jobs.companyName, matched)))
    .orderBy(desc(jobs.discoveredAt))
    .limit(150);
  if (rows.length === 0) return null;

  const nameCounts = new Map<string, number>();
  const scopeCounts: Record<RemoteScope, number> = { WORLDWIDE: 0, REGION: 0, COUNTRY: 0, UNKNOWN: 0 };
  const sources = new Map<string, { source: string; name: string; count: number }>();
  const skillCounts = new Map<string, number>();
  const mins: number[] = [];
  const maxs: number[] = [];
  let withPay = 0;
  let newestMs = 0;
  for (const row of rows) {
    nameCounts.set(row.companyName, (nameCounts.get(row.companyName) ?? 0) + 1);
    const scope: RemoteScope = (row.remoteScope as RemoteScope) || 'UNKNOWN';
    if (scope in scopeCounts) scopeCounts[scope] += 1;
    else scopeCounts.UNKNOWN += 1;
    const src = sources.get(row.source) ?? { source: row.source, name: row.sourceName || row.source, count: 0 };
    src.count += 1;
    sources.set(row.source, src);
    const seen = new Set<string>();
    for (const raw of row.skillsRequired ?? []) {
      const skill = canonicalSkill(String(raw));
      const key = skill.toLowerCase();
      if (!skill || seen.has(key)) continue;
      seen.add(key);
      skillCounts.set(skill, (skillCounts.get(skill) ?? 0) + 1);
    }
    const min = row.salaryAnnualUsdMin ?? null;
    const max = row.salaryAnnualUsdMax ?? min;
    if (min != null && min > 0) mins.push(min);
    if (max != null && max > 0) maxs.push(max);
    if ((min != null && min > 0) || (max != null && max > 0)) withPay += 1;
    const t = (row.postedAt ?? row.discoveredAt).getTime();
    if (t > newestMs) newestMs = t;
  }
  mins.sort((a, b) => a - b);
  maxs.sort((a, b) => a - b);
  const name = Array.from(nameCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0];
  const profile = user && user.role !== 'EMPLOYER' && isProfileMatchable(user.profile) ? user.profile : null;
  const take = Math.max(1, Math.min(150, Math.round(Number(options?.limit) || 48)));
  const records = jobRowsToRecords(rows.slice(0, take)).map((record) => addMatch(record, profile));

  return {
    name,
    slug,
    companyNames: matched,
    jobs: records,
    remoteCount: rows.length,
    withPay,
    medianMin: median(mins),
    medianMax: median(maxs),
    scopeCounts,
    sources: Array.from(sources.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    topSkills: topEntries(skillCounts, 8, 2).map((s) => ({ skill: s.name, count: s.count })),
    newestAt: newestMs > 0 ? new Date(newestMs).toISOString() : null,
  };
}

export interface NomadWeeklyData {
  summary: NomadWeeklySummary;
  jobs: JobWithMatch[];
}

/** Remote listings added to JOBVANTA in the last 7 days, plus real counts from those listings. */
export async function getNomadWeekly(user?: PublicUser | null, limit = 48): Promise<NomadWeeklyData> {
  const db = await getDb();
  const take = Math.max(1, Math.min(120, Math.round(Number(limit) || 48)));
  const now = Date.now();
  const weekAgo = new Date(now - 7 * 86400000);
  const dayAgo = now - 86400000;
  const weekWhere = and(activeWhere(), remoteWhere(), gte(jobs.discoveredAt, weekAgo));
  // Summary reads compact fields from every listing added this week (no
  // description payload); the cards below load full rows for the newest 48.
  const [summaryRows, jobRows] = await Promise.all([
    db
      .select({
        companyName: jobs.companyName,
        source: jobs.source,
        sourceName: jobs.sourceName,
        skillsRequired: jobs.skillsRequired,
        salaryAnnualUsdMin: jobs.salaryAnnualUsdMin,
        salaryAnnualUsdMax: jobs.salaryAnnualUsdMax,
        discoveredAt: jobs.discoveredAt,
      })
      .from(jobs)
      .where(weekWhere)
      .limit(3000),
    db.select().from(jobs).where(weekWhere).orderBy(desc(jobs.discoveredAt)).limit(take),
  ]);

  const companies = new Map<string, number>();
  const skills = new Map<string, number>();
  const sources = new Map<string, { source: string; name: string; count: number }>();
  let newToday = 0;
  let newWithPay = 0;
  for (const row of summaryRows) {
    if (row.discoveredAt.getTime() >= dayAgo) newToday += 1;
    const min = row.salaryAnnualUsdMin ?? null;
    const max = row.salaryAnnualUsdMax ?? null;
    if ((min != null && min > 0) || (max != null && max > 0)) newWithPay += 1;
    const company = (row.companyName || '').trim();
    if (company) companies.set(company, (companies.get(company) ?? 0) + 1);
    const seen = new Set<string>();
    for (const raw of row.skillsRequired ?? []) {
      const skill = canonicalSkill(String(raw));
      const key = skill.toLowerCase();
      if (!skill || seen.has(key)) continue;
      seen.add(key);
      skills.set(skill, (skills.get(skill) ?? 0) + 1);
    }
    const src = sources.get(row.source) ?? { source: row.source, name: row.sourceName || row.source, count: 0 };
    src.count += 1;
    sources.set(row.source, src);
  }

  const summary: NomadWeeklySummary = {
    newThisWeek: summaryRows.length,
    newWithPay,
    newToday,
    topCompanies: topEntries(companies, 8),
    topSkills: topEntries(skills, 8, 2).map((s) => ({ skill: s.name, count: s.count })),
    topSources: Array.from(sources.values())
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 6),
  };

  const profile = user && user.role !== 'EMPLOYER' && isProfileMatchable(user.profile) ? user.profile : null;
  const records = jobRowsToRecords(jobRows).map((record) => addMatch(record, profile));
  return { summary, jobs: records };
}
