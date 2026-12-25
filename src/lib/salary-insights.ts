import { and, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import { jobs } from '@/db/schema';
import { COUNTRY_OPTIONS, countryLabel } from '@/lib/jobs/search';

export interface SalaryInsightGroup {
  label: string;
  count: number;
  medianMin: number;
  medianMax: number;
  medianMid: number;
}

export interface SalaryInsights {
  filters: { q: string; country: string; countryName: string; location: string };
  totalActiveJobs: number;
  paidJobs: number;
  coveragePct: number;
  medianMin: number | null;
  medianMax: number | null;
  medianMid: number | null;
  p25Mid: number | null;
  p75Mid: number | null;
  bySeniority: SalaryInsightGroup[];
  topEmployers: SalaryInsightGroup[];
  topLocations: SalaryInsightGroup[];
  methodology: string;
  currencyNote: string;
}

export interface SalaryInsightQuery {
  q?: string;
  country?: string;
  location?: string;
}

interface PaidRow {
  title: string;
  companyName: string;
  location: string;
  experienceLevel: string;
  min: number;
  max: number;
  mid: number;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/**
 * PostgreSQL's regex engine uses \y for a word boundary; \b means backspace.
 * The shared COUNTRY_OPTIONS patterns use JavaScript-style \b, so translate
 * them before sending the pattern to SQL.
 */
function toPostgresPattern(pattern: string): string {
  return pattern.replace(/\\b/g, '\\y');
}

/** Linear-interpolated quantile on an ascending numeric array. */
export function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * Math.min(1, Math.max(0, p));
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

function round(value: number): number {
  return Math.round(value);
}

function summarize(label: string, rows: PaidRow[]): SalaryInsightGroup {
  const mins = rows.map((r) => r.min).sort((a, b) => a - b);
  const maxs = rows.map((r) => r.max).sort((a, b) => a - b);
  const mids = rows.map((r) => r.mid).sort((a, b) => a - b);
  return {
    label,
    count: rows.length,
    medianMin: round(quantile(mins, 0.5)),
    medianMax: round(quantile(maxs, 0.5)),
    medianMid: round(quantile(mids, 0.5)),
  };
}

function seniorityBucket(level: string): string {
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

const SENIORITY_ORDER = ['Entry level', 'Mid-level', 'Senior / Lead', 'Executive', 'Not stated'];

/**
 * Compute pay statistics from active listings that publish a pay range.
 * Nothing is estimated or imputed: listings without published pay are counted
 * only in the coverage figure, never in the statistics.
 */
export async function computeSalaryInsights(params: SalaryInsightQuery = {}): Promise<SalaryInsights> {
  const q = (params.q || '').trim().slice(0, 80);
  const location = (params.location || '').trim().slice(0, 80);
  const countryValue = (params.country || '').trim().toLowerCase();
  const country = COUNTRY_OPTIONS.find((c) => c.value === countryValue) ?? null;

  const db = await getDb();
  const conds: SQL[] = [eq(jobs.status, 'ACTIVE'), eq(jobs.isActive, true)];

  const tokens = q
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9+#.\-]/g, ''))
    .filter((t) => t.length >= 2)
    .slice(0, 6);
  for (const token of tokens) {
    const like = `%${escapeLike(token)}%`;
    const tokenCond = or(ilike(jobs.title, like), ilike(jobs.category, like));
    if (tokenCond) conds.push(tokenCond);
  }
  if (location) conds.push(ilike(jobs.location, `%${escapeLike(location)}%`));
  if (country) conds.push(sql`${jobs.location} ~* ${toPostgresPattern(country.pattern)}`);

  const rows = await db
    .select({
      title: jobs.title,
      companyName: jobs.companyName,
      location: jobs.location,
      experienceLevel: jobs.experienceLevel,
      salaryAnnualUsdMin: jobs.salaryAnnualUsdMin,
      salaryAnnualUsdMax: jobs.salaryAnnualUsdMax,
    })
    .from(jobs)
    .where(and(...conds))
    .limit(20000);

  const paid: PaidRow[] = [];
  for (const row of rows) {
    const a = row.salaryAnnualUsdMin;
    const b = row.salaryAnnualUsdMax;
    const candidates = [a, b].filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
    if (candidates.length === 0) continue;
    const min = Math.min(...candidates);
    const max = Math.max(...candidates);
    paid.push({
      title: row.title,
      companyName: row.companyName,
      location: row.location || 'Location not specified',
      experienceLevel: row.experienceLevel,
      min,
      max,
      mid: (min + max) / 2,
    });
  }

  const totalActiveJobs = rows.length;
  const paidJobs = paid.length;
  const coveragePct = totalActiveJobs > 0 ? Math.round((paidJobs / totalActiveJobs) * 100) : 0;

  let medianMin: number | null = null;
  let medianMax: number | null = null;
  let medianMid: number | null = null;
  let p25Mid: number | null = null;
  let p75Mid: number | null = null;

  if (paidJobs > 0) {
    const mins = paid.map((r) => r.min).sort((x, y) => x - y);
    const maxs = paid.map((r) => r.max).sort((x, y) => x - y);
    const mids = paid.map((r) => r.mid).sort((x, y) => x - y);
    medianMin = round(quantile(mins, 0.5));
    medianMax = round(quantile(maxs, 0.5));
    medianMid = round(quantile(mids, 0.5));
    p25Mid = round(quantile(mids, 0.25));
    p75Mid = round(quantile(mids, 0.75));
  }

  // Seniority breakdown (only groups with at least 3 paid listings).
  const seniorityGroups = new Map<string, PaidRow[]>();
  for (const row of paid) {
    const bucket = seniorityBucket(row.experienceLevel);
    const list = seniorityGroups.get(bucket) ?? [];
    list.push(row);
    seniorityGroups.set(bucket, list);
  }
  const bySeniority = SENIORITY_ORDER.filter((label) => (seniorityGroups.get(label)?.length ?? 0) >= 3).map((label) =>
    summarize(label, seniorityGroups.get(label)!),
  );

  // Top employers (at least 3 paid listings, top 5).
  const employerGroups = new Map<string, PaidRow[]>();
  for (const row of paid) {
    const key = row.companyName.trim();
    if (!key) continue;
    const list = employerGroups.get(key) ?? [];
    list.push(row);
    employerGroups.set(key, list);
  }
  const topEmployers = Array.from(employerGroups.entries())
    .filter(([, list]) => list.length >= 3)
    .map(([name, list]) => summarize(name, list))
    .sort((a, b) => b.count - a.count || b.medianMid - a.medianMid)
    .slice(0, 5);

  // Top locations (first part of the location text, at least 3 paid listings, top 5).
  const locationGroups = new Map<string, PaidRow[]>();
  for (const row of paid) {
    const key = row.location.split(',')[0]!.trim();
    if (!key) continue;
    const list = locationGroups.get(key) ?? [];
    list.push(row);
    locationGroups.set(key, list);
  }
  const topLocations = Array.from(locationGroups.entries())
    .filter(([, list]) => list.length >= 3)
    .map(([name, list]) => summarize(name, list))
    .sort((a, b) => b.count - a.count || b.medianMid - a.medianMid)
    .slice(0, 5);

  const listingWord = paidJobs === 1 ? 'listing' : 'listings';
  const methodology = `Based on ${paidJobs.toLocaleString('en-US')} active JOBVANTA ${listingWord} that ${paidJobs === 1 ? 'states' : 'state'} pay, converted to USD per year using fixed exchange rates. Not a market survey.`;
  const currencyNote =
    'Pay is annualized (hourly × 2,080 hours, monthly × 12) and converted to USD with fixed exchange rates for comparison. Each listing keeps its original currency and pay period.';

  return {
    filters: {
      q,
      country: country?.value ?? '',
      countryName: country?.label ?? '',
      location,
    },
    totalActiveJobs,
    paidJobs,
    coveragePct,
    medianMin,
    medianMax,
    medianMid,
    p25Mid,
    p75Mid,
    bySeniority,
    topEmployers,
    topLocations,
    methodology,
    currencyNote,
  };
}

export { countryLabel };
