import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { jobs } from '@/db/schema';
import { cacheGet, cacheSet } from '@/lib/cache';
import { COUNTRY_OPTIONS } from '@/lib/countries';
import { REMOTE_SCOPE_LABELS } from '@/lib/remote-prefs';
import type { RemoteScope } from '@/lib/types';

export interface NomadPayGroup {
  label: string;
  count: number;
  medianMin: number;
  medianMax: number;
  medianMid: number;
}

export interface NomadPayInsights {
  remotePaid: number;
  remoteTotal: number;
  coveragePct: number;
  medianMin: number | null;
  medianMax: number | null;
  medianMid: number | null;
  p25Mid: number | null;
  p75Mid: number | null;
  hourlyCount: number;
  hourlyMedianUsd: number | null;
  yearlyCount: number;
  yearlyMedianUsd: number | null;
  byLevel: NomadPayGroup[];
  byRole: NomadPayGroup[];
  byScope: NomadPayGroup[];
  byCountry: NomadPayGroup[];
  comparison: { onSitePaid: number; onSiteMedianMid: number | null; differencePct: number | null };
  methodology: string;
  generatedAt: string;
}

interface PayRow {
  experienceLevel: string;
  category: string;
  industry: string;
  salaryPeriod: string | null;
  remoteScope: string;
  country: string;
  min: number;
  max: number;
  mid: number;
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * Math.min(1, Math.max(0, p));
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(quantile(sorted, 0.5));
}

function summarize(label: string, rows: PayRow[]): NomadPayGroup {
  const mins = rows.map((r) => r.min).sort((a, b) => a - b);
  const maxs = rows.map((r) => r.max).sort((a, b) => a - b);
  const mids = rows.map((r) => r.mid).sort((a, b) => a - b);
  return {
    label,
    count: rows.length,
    medianMin: Math.round(quantile(mins, 0.5)),
    medianMax: Math.round(quantile(maxs, 0.5)),
    medianMid: Math.round(quantile(mids, 0.5)),
  };
}

function levelBucket(level: string): string {
  switch (level) {
    case 'ENTRY':
    case 'INTERNSHIP':
    case 'APPRENTICESHIP':
      return 'Entry level';
    case 'MID':
      return 'Mid-level';
    case 'SENIOR':
    case 'LEAD':
      return 'Senior / Lead';
    case 'EXECUTIVE':
      return 'Executive';
    default:
      return 'Not stated';
  }
}

const LEVEL_ORDER = ['Entry level', 'Mid-level', 'Senior / Lead', 'Executive', 'Not stated'];

function makeRow(min: number | null, max: number | null, extra: Omit<PayRow, 'min' | 'max' | 'mid'>): PayRow | null {
  const candidates = [min, max].filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (candidates.length === 0) return null;
  const low = Math.min(...candidates);
  const high = Math.max(...candidates);
  return { ...extra, min: low, max: high, mid: (low + high) / 2 };
}

/**
 * Pay statistics for active remote listings only. Every figure comes from
 * listings that publish pay. Nothing is estimated for listings without pay.
 * Remote vs on-site compares remote listings with on-site listings.
 */
export async function getNomadPayInsights(): Promise<NomadPayInsights> {
  const cached = await cacheGet<NomadPayInsights>('nomad:pay');
  if (cached) return cached;

  const db = await getDb();
  const rows = await db
    .select({
      isRemote: jobs.isRemote,
      workplaceType: jobs.workplaceType,
      experienceLevel: jobs.experienceLevel,
      category: jobs.category,
      industry: jobs.industry,
      salaryPeriod: jobs.salaryPeriod,
      remoteScope: jobs.remoteScope,
      location: jobs.location,
      salaryAnnualUsdMin: jobs.salaryAnnualUsdMin,
      salaryAnnualUsdMax: jobs.salaryAnnualUsdMax,
    })
    .from(jobs)
    .where(and(eq(jobs.status, 'ACTIVE'), eq(jobs.isActive, true)))
    .limit(20000);

  let remoteTotal = 0;
  const remotePaid: PayRow[] = [];
  const onSitePaid: PayRow[] = [];

  for (const row of rows) {
    const isRemote = row.isRemote || row.workplaceType === 'REMOTE';
    const country = COUNTRY_OPTIONS.find((c) => new RegExp(c.pattern, 'i').test(row.location || ''))?.label ?? '';
    const extra = {
      experienceLevel: row.experienceLevel,
      category: row.category || '',
      industry: row.industry || '',
      salaryPeriod: row.salaryPeriod,
      remoteScope: (row.remoteScope as RemoteScope) || 'UNKNOWN',
      country,
    };
    if (isRemote) {
      remoteTotal += 1;
      const paid = makeRow(row.salaryAnnualUsdMin, row.salaryAnnualUsdMax, extra);
      if (paid) remotePaid.push(paid);
    } else if (row.workplaceType === 'ONSITE') {
      const paid = makeRow(row.salaryAnnualUsdMin, row.salaryAnnualUsdMax, extra);
      if (paid) onSitePaid.push(paid);
    }
  }

  const remotePaidCount = remotePaid.length;
  const coveragePct = remoteTotal > 0 ? Math.round((remotePaidCount / remoteTotal) * 100) : 0;
  const mins = remotePaid.map((r) => r.min).sort((a, b) => a - b);
  const maxs = remotePaid.map((r) => r.max).sort((a, b) => a - b);
  const mids = remotePaid.map((r) => r.mid).sort((a, b) => a - b);

  const medianMin = remotePaidCount > 0 ? Math.round(quantile(mins, 0.5)) : null;
  const medianMax = remotePaidCount > 0 ? Math.round(quantile(maxs, 0.5)) : null;
  const medianMid = remotePaidCount > 0 ? Math.round(quantile(mids, 0.5)) : null;
  const p25Mid = remotePaidCount > 0 ? Math.round(quantile(mids, 0.25)) : null;
  const p75Mid = remotePaidCount > 0 ? Math.round(quantile(mids, 0.75)) : null;

  // Hourly-equivalent and yearly figures from listings that state those pay periods.
  const hourlyRows = remotePaid.filter((r) => (r.salaryPeriod || '').toUpperCase() === 'HOUR');
  const yearlyRows = remotePaid.filter((r) => {
    const period = (r.salaryPeriod || 'YEAR').toUpperCase();
    return period === 'YEAR';
  });
  const hourlyMedianUsd = median(hourlyRows.map((r) => r.mid / 2080));
  const yearlyMedianUsd = median(yearlyRows.map((r) => r.mid));

  // Pay by experience level (groups with at least 2 paid remote listings).
  const levelGroups = new Map<string, PayRow[]>();
  for (const row of remotePaid) {
    const bucket = levelBucket(row.experienceLevel);
    const list = levelGroups.get(bucket) ?? [];
    list.push(row);
    levelGroups.set(bucket, list);
  }
  const byLevel = LEVEL_ORDER.filter((label) => (levelGroups.get(label)?.length ?? 0) >= 2).map((label) =>
    summarize(label, levelGroups.get(label)!),
  );

  // Pay by role (listing category or industry, groups with at least 2 paid remote listings).
  const roleGroups = new Map<string, PayRow[]>();
  for (const row of remotePaid) {
    const key = (row.category || row.industry || 'Other').trim() || 'Other';
    if (/^general$/i.test(key)) continue;
    const list = roleGroups.get(key) ?? [];
    list.push(row);
    roleGroups.set(key, list);
  }
  const byRole = Array.from(roleGroups.entries())
    .filter(([, list]) => list.length >= 2)
    .map(([label, list]) => summarize(label, list))
    .sort((a, b) => b.count - a.count || b.medianMid - a.medianMid)
    .slice(0, 6);

  // Pay by remote eligibility scope (groups with at least 2 paid remote listings).
  const scopeOrder: RemoteScope[] = ['WORLDWIDE', 'REGION', 'COUNTRY', 'UNKNOWN'];
  const scopeGroups = new Map<string, PayRow[]>();
  for (const row of remotePaid) {
    const label = REMOTE_SCOPE_LABELS[row.remoteScope as RemoteScope] ?? 'Region not stated';
    const list = scopeGroups.get(label) ?? [];
    list.push(row);
    scopeGroups.set(label, list);
  }
  const byScope = scopeOrder
    .map((scope) => ({ label: REMOTE_SCOPE_LABELS[scope], rows: scopeGroups.get(REMOTE_SCOPE_LABELS[scope]) ?? [] }))
    .filter((entry) => entry.rows.length >= 2)
    .map((entry) => summarize(entry.label, entry.rows));

  // Pay by country named in the listing location (groups with at least 2 paid remote listings).
  const countryGroups = new Map<string, PayRow[]>();
  for (const row of remotePaid) {
    if (!row.country) continue;
    const list = countryGroups.get(row.country) ?? [];
    list.push(row);
    countryGroups.set(row.country, list);
  }
  const byCountry = Array.from(countryGroups.entries())
    .filter(([, list]) => list.length >= 2)
    .map(([label, list]) => summarize(label, list))
    .sort((a, b) => b.count - a.count || b.medianMid - a.medianMid)
    .slice(0, 8);

  const onSiteMid = onSitePaid.length > 0 ? median(onSitePaid.map((r) => r.mid)) : null;
  const differencePct =
    medianMid != null && onSiteMid != null && onSiteMid > 0 ? Math.round(((medianMid - onSiteMid) / onSiteMid) * 100) : null;

  const methodology =
    `Based on ${remotePaidCount.toLocaleString('en-US')} active remote listing${remotePaidCount === 1 ? '' : 's'} that ${remotePaidCount === 1 ? 'states' : 'state'} pay, converted to USD per year with fixed exchange rates. ` +
    `Pay by level, role, eligibility, and country only shows groups with at least 2 paid remote listings. Country groups use the country named in the listing location. ` +
    `Remote vs on-site compares remote listings with ${onSitePaid.length.toLocaleString('en-US')} on-site listing${onSitePaid.length === 1 ? '' : 's'} that state pay. Not a market survey.`;

  const insights: NomadPayInsights = {
    remotePaid: remotePaidCount,
    remoteTotal,
    coveragePct,
    medianMin,
    medianMax,
    medianMid,
    p25Mid,
    p75Mid,
    hourlyCount: hourlyRows.length,
    hourlyMedianUsd,
    yearlyCount: yearlyRows.length,
    yearlyMedianUsd,
    byLevel,
    byRole,
    byScope,
    byCountry,
    comparison: { onSitePaid: onSitePaid.length, onSiteMedianMid: onSiteMid, differencePct },
    methodology,
    generatedAt: new Date().toISOString(),
  };

  await cacheSet('nomad:pay', insights, 300);
  return insights;
}
