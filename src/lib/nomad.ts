import { and, eq, or, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { jobs } from '@/db/schema';
import { cacheGet, cacheSet } from '@/lib/cache';
import { COUNTRY_OPTIONS, parseJobQuery } from '@/lib/jobs/search';
import { canonicalSkill } from '@/lib/jobs/taxonomy';
import { isRemoteScope } from './remote-prefs';
import {
  NOMAD_DEFAULT_LIMIT,
  NOMAD_MAX_LIMIT,
  buildNomadSearchParams,
  isNomadCategory,
  nomadCategoryDefaults,
  type NomadCategoryId,
  type NomadFilters,
  type NomadOverview,
  type NomadSkillGap,
} from './nomad-shared';
import type { RemoteScope, UserProfile } from './types';

export {
  NOMAD_CATEGORY_IDS,
  NOMAD_DEFAULT_LIMIT,
  NOMAD_HIGH_PAY_MIN,
  NOMAD_MAX_LIMIT,
  applyNomadCategory,
  buildNomadSearchParams,
  isNomadCategory,
  nomadAlertName,
  nomadCategoryDefaults,
  nomadQueryString,
  nomadSavedSearchParams,
} from './nomad-shared';
export type { NomadCategoryId, NomadFilters, NomadOverview, NomadSkillGap } from './nomad-shared';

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

/**
 * Live stats about remote listings only. Every number comes from active jobs
 * that the source marked remote; nothing is estimated or extrapolated.
 */
export async function getNomadOverview(): Promise<NomadOverview> {
  const cached = await cacheGet<NomadOverview>('nomad:overview');
  if (cached) return cached;
  const db = await getDb();
  const active = and(eq(jobs.status, 'ACTIVE'), eq(jobs.isActive, true));
  const remote = or(eq(jobs.isRemote, true), eq(jobs.workplaceType, 'REMOTE'))!;
  const [totalRows, remoteCountRows, rows] = await Promise.all([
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
      })
      .from(jobs)
      .where(and(active, remote))
      .limit(2000),
  ]);

  const totalActive = totalRows[0]?.count ?? 0;
  const remoteActive = remoteCountRows[0]?.count ?? 0;
  const remoteSharePct = totalActive > 0 ? Math.round((remoteActive / totalActive) * 100) : 0;
  const weekAgo = Date.now() - 7 * 86400000;
  const newThisWeek = rows.filter((row) => row.discoveredAt.getTime() >= weekAgo).length;

  const mins: number[] = [];
  const maxs: number[] = [];
  let withPay = 0;
  const companyCounts = new Map<string, number>();
  const skillCounts = new Map<string, number>();
  const sourceCounts = new Map<string, { source: string; name: string; count: number }>();
  const currencyCounts = new Map<string, number>();
  const scopeCounts: Record<RemoteScope, number> = { WORLDWIDE: 0, REGION: 0, COUNTRY: 0, UNKNOWN: 0 };

  for (const row of rows) {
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

  const overview: NomadOverview = {
    totalActive,
    remoteActive,
    remoteSharePct,
    newThisWeek,
    withPay,
    medianMin: median(mins),
    medianMax: median(maxs),
    topCompanies: Array.from(companyCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 10)
      .map(([name, count]) => ({ name, count })),
    topSkills: Array.from(skillCounts.entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 10)
      .map(([skill, count]) => ({ skill, count })),
    topSources: Array.from(sourceCounts.values())
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 8)
      .map((s) => ({ source: s.source, name: s.name, count: s.count })),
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
