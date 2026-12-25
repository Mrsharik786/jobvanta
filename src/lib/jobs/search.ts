import { and, desc, eq, gte, ilike, inArray, lte, ne, or, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, companies, jobs, savedJobs, type JobRow } from '@/db/schema';
import { cacheGet, cacheSet } from '@/lib/cache';
import { jobRowsToRecords, jobRowToRecord } from './convert';
import { isProfileMatchable, scoreJob } from './match';
import { isRemoteScope } from '../remote-prefs';
import type {
  ApplicationStatus,
  JobMatch,
  JobRecord,
  JobWithMatch,
  PublicUser,
  RemoteScope,
  UserProfile,
} from '../types';
import type { CompanyRow as CompanyTableRow } from '@/db/schema';

export type JobSort = 'recent' | 'match' | 'salary';

export const FEED_CATEGORY_IDS = [
  'best',
  'recent',
  'near',
  'remote',
  'entry',
  'no-experience',
  'internships',
  'apprenticeships',
  'high-paying',
  'skills',
  'may-qualify',
] as const;

export type FeedCategoryId = (typeof FEED_CATEGORY_IDS)[number];

export interface JobSearchParams {
  q?: string;
  location?: string;
  workplace?: '' | 'REMOTE' | 'HYBRID' | 'ONSITE';
  employmentTypes?: string[];
  experienceLevels?: string[];
  education?: string[];
  industries?: string[];
  source?: string;
  /** Country code from COUNTRY_OPTIONS. Matches the listing location text (estimated, not a stored field). */
  country?: string;
  /** ISO currency code of the listed pay, e.g. USD or EUR. */
  currency?: string;
  /** Match a company name in the listing (used by the Nomad Center). */
  company?: string;
  /** Remote eligibility read from the listing text. */
  remoteScope?: RemoteScope | '';
  minSalaryAnnual?: number | null;
  postedDays?: number | null;
  sort?: JobSort;
  page?: number;
  limit?: number;
  category?: FeedCategoryId | '';
  /** Internal use by the assistant. */
  noDegree?: boolean;
  includeEntry?: boolean;
}

export interface JobSearchResult {
  jobs: JobWithMatch[];
  total: number;
  page: number;
  pages: number;
  sort: JobSort;
  profileUsed: boolean;
}

export interface JobFacets {
  sources: Array<{ value: string; count: number }>;
  industries: Array<{ value: string; count: number }>;
  employmentTypes: Array<{ value: string; count: number }>;
  totalActive: number;
  companies: number;
  countries: number;
  currencies: Array<{ value: string; count: number }>;
}

/**
 * Country filters match country names, regions, and common state/province codes
 * in the listing location text. Listings rarely store a structured country, so
 * treat these filters as a match on the location text, not verified geography.
 */
export const COUNTRY_OPTIONS: Array<{ value: string; label: string; pattern: string }> = [
  // Patterns must work in both POSIX (PostgreSQL ~*) and JavaScript regex, so they use explicit boundaries instead of \b (\\y in Postgres).
  { value: 'us', label: 'United States', pattern: '(united states|(^|[^a-z0-9])usa([^a-z0-9]|$)|(^|[^a-z0-9])u\\.s\\.|,\\s*(al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy)([^a-z0-9]|$))' },
  { value: 'ca', label: 'Canada', pattern: '(canada|,\\s*(on|qc|bc|ab|mb|sk|ns|nb|pe|yt|nt|nu)([^a-z0-9]|$))' },
  { value: 'uk', label: 'United Kingdom', pattern: '(united kingdom|(^|[^a-z0-9])uk([^a-z0-9]|$)|england|scotland|wales|northern ireland)' },
  { value: 'au', label: 'Australia', pattern: '(australia|,\\s*(nsw|vic|qld|wa|sa|tas|act|nt)([^a-z0-9]|$))' },
  { value: 'de', label: 'Germany', pattern: '(germany|deutschland|berlin|munich|münchen|frankfurt|hamburg)' },
  { value: 'fr', label: 'France', pattern: '(france|paris|lyon|marseille|toulouse)' },
  { value: 'nl', label: 'Netherlands', pattern: '(netherlands|amsterdam|rotterdam|utrecht)' },
  { value: 'in', label: 'India', pattern: '(india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|chennai|gurgaon|noida|kolkata)' },
  { value: 'es', label: 'Spain', pattern: '(spain|españa|espana|madrid|barcelona|valencia)' },
  { value: 'it', label: 'Italy', pattern: '(italy|italia|milan|rome|roma|turin)' },
  { value: 'pl', label: 'Poland', pattern: '(poland|polska|warsaw|warszawa|krakow|kraków|wroclaw|wrocław)' },
  { value: 'br', label: 'Brazil', pattern: '(brazil|brasil|são paulo|sao paulo|rio de janeiro)' },
  { value: 'mx', label: 'Mexico', pattern: '(mexico|méxico|mexico city|guadalajara|monterrey)' },
  { value: 'sg', label: 'Singapore', pattern: '(singapore)' },
  { value: 'jp', label: 'Japan', pattern: '(japan|tokyo|osaka)' },
  { value: 'ch', label: 'Switzerland', pattern: '(switzerland|zurich|zürich|geneva|basel)' },
  { value: 'se', label: 'Sweden', pattern: '(sweden|stockholm|gothenburg)' },
  { value: 'ie', label: 'Ireland', pattern: '(ireland|dublin|galway|cork)' },
];

export function countryLabel(value: string): string {
  return COUNTRY_OPTIONS.find((c) => c.value === value)?.label ?? value;
}

const VALID_EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'FREELANCE', 'INTERNSHIP', 'APPRENTICESHIP', 'TEMPORARY', 'VOLUNTEER', 'OTHER'];
const VALID_LEVELS = ['ENTRY', 'MID', 'SENIOR', 'LEAD', 'EXECUTIVE', 'INTERNSHIP', 'APPRENTICESHIP', 'UNKNOWN'];
const VALID_EDUCATION = ['NONE', 'HIGH_SCHOOL', 'ASSOCIATE', 'BACHELOR', 'MASTER', 'DOCTORATE', 'UNKNOWN'];

function cleanStringArray(value: string | null | undefined, allowed?: string[]): string[] {
  if (!value) return [];
  const arr = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return allowed ? arr.filter((v) => allowed.includes(v)) : arr;
}

export function parseJobQuery(sp: URLSearchParams): JobSearchParams {
  const num = (key: string) => {
    const v = sp.get(key);
    if (!v) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const minHourly = num('minHourly');
  const minSalary = num('minSalary');
  const salaryPeriod = sp.get('salaryPeriod') || 'YEAR';
  let minSalaryAnnual: number | null = null;
  if (minSalary != null && minSalary > 0) {
    minSalaryAnnual = salaryPeriod === 'HOUR' ? Math.round(minSalary * 2080) : Math.round(minSalary);
  } else if (minHourly != null && minHourly > 0) {
    minSalaryAnnual = Math.round(minHourly * 2080);
  }
  const rawSort = sp.get('sort');
  const sort: JobSort = rawSort === 'match' || rawSort === 'salary' ? rawSort : 'recent';
  const category = sp.get('category') as FeedCategoryId | null;
  const workplace = sp.get('workplace') || '';
  return {
    q: (sp.get('q') || '').trim().slice(0, 120),
    location: (sp.get('location') || '').trim().slice(0, 100),
    workplace: workplace === 'REMOTE' || workplace === 'HYBRID' || workplace === 'ONSITE' ? workplace : '',
    employmentTypes: cleanStringArray(sp.get('type'), VALID_EMPLOYMENT_TYPES),
    experienceLevels: cleanStringArray(sp.get('level'), VALID_LEVELS),
    education: cleanStringArray(sp.get('education'), VALID_EDUCATION),
    industries: cleanStringArray(sp.get('industry')),
    source: (sp.get('source') || '').trim(),
    country: (sp.get('country') || '').trim().toLowerCase().slice(0, 12),
    currency: (sp.get('currency') || '').trim().toUpperCase().slice(0, 3),
    company: (sp.get('company') || '').trim().slice(0, 100),
    remoteScope: isRemoteScope(sp.get('scope')) ? (sp.get('scope') as RemoteScope) : '',
    minSalaryAnnual,
    postedDays: num('posted'),
    sort,
    page: Math.max(1, num('page') ?? 1),
    limit: Math.max(1, Math.min(48, num('limit') ?? 12)),
    category: category && (FEED_CATEGORY_IDS as readonly string[]).includes(category) ? category : '',
  };
}

export function paramsToQueryString(params: JobSearchParams): string {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.location) sp.set('location', params.location);
  if (params.workplace) sp.set('workplace', params.workplace);
  if (params.employmentTypes?.length) sp.set('type', params.employmentTypes.join(','));
  if (params.experienceLevels?.length) sp.set('level', params.experienceLevels.join(','));
  if (params.education?.length) sp.set('education', params.education.join(','));
  if (params.industries?.length) sp.set('industry', params.industries.join(','));
  if (params.source) sp.set('source', params.source);
  if (params.country) sp.set('country', params.country);
  if (params.currency) sp.set('currency', params.currency);
  if (params.company) sp.set('company', params.company);
  if (params.remoteScope) sp.set('scope', params.remoteScope);
  if (params.minSalaryAnnual) sp.set('minSalary', String(params.minSalaryAnnual));
  if (params.postedDays) sp.set('posted', String(params.postedDays));
  if (params.sort) sp.set('sort', params.sort);
  if (params.page && params.page > 1) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.category) sp.set('category', params.category);
  return sp.toString();
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/** Build the SQL filter for a job search. Also used by saved-search alerts. */
export function buildWhere(params: JobSearchParams, profile?: UserProfile | null): SQL | undefined {
  const conds: SQL[] = [eq(jobs.status, 'ACTIVE'), eq(jobs.isActive, true)];

  const q = (params.q || '').trim();
  if (q) {
    const tokens = q
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.replace(/[^a-z0-9+#.\-]/g, ''))
      .filter((t) => t.length >= 2)
      .slice(0, 8);
    const tokenConds: SQL[] = [];
    for (const token of tokens) {
      const like = `%${escapeLike(token)}%`;
      const tokenCond = or(
        ilike(jobs.title, like),
        ilike(jobs.companyName, like),
        ilike(jobs.description, like),
        ilike(jobs.location, like),
        ilike(jobs.category, like),
        sql`${jobs.skillsRequired}::text ilike ${like}`,
        sql`${jobs.tags}::text ilike ${like}`,
      );
      if (tokenCond) tokenConds.push(tokenCond);
    }
    // Indexed full-text search (GIN on jobs.search_vector) handles stemming and
    // multi-word relevance; substring ILIKE keeps partial words working.
    if (q.length >= 2) {
      tokenConds.push(sql`"jobs"."search_vector" @@ websearch_to_tsquery('english', ${q})`);
    }
    if (tokenConds.length > 0) conds.push(or(...tokenConds)!);
  }

  let location = (params.location || '').trim();
  if (!location && params.category === 'near' && profile) {
    location = (profile.location || profile.preferredLocations[0] || '').trim();
  }
  if (location) {
    const primary = location.split(',')[0]!.trim();
    const like = `%${escapeLike(primary)}%`;
    const tokens = location
      .split(/[,\s]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2 && !['remote', 'hybrid', 'onsite', 'on', 'site', 'the', 'and'].includes(t.toLowerCase()));
    const locConds: SQL[] = [ilike(jobs.location, like)];
    if (tokens.length > 1) {
      for (const token of tokens.slice(1, 3)) locConds.push(ilike(jobs.location, `%${escapeLike(token)}%`));
    }
    if (params.workplace === 'REMOTE' || !params.workplace) {
      // Keep location filtering strict for non-remote searches. Remote-only searches use workplace.
    }
    conds.push(or(...locConds)!);
  }

  const wp = params.workplace;
  if (wp === 'REMOTE') {
    conds.push(or(eq(jobs.isRemote, true), eq(jobs.workplaceType, 'REMOTE'))!);
  } else if (wp === 'HYBRID') {
    conds.push(eq(jobs.workplaceType, 'HYBRID'));
  } else if (wp === 'ONSITE') {
    conds.push(eq(jobs.workplaceType, 'ONSITE'));
  }

  let employmentTypes = params.employmentTypes ?? [];
  if (params.category === 'internships') employmentTypes = ['INTERNSHIP'];
  if (params.category === 'apprenticeships') employmentTypes = ['APPRENTICESHIP'];
  if (employmentTypes.length) conds.push(inArray(jobs.employmentType, employmentTypes));

  let levels = params.experienceLevels ?? [];
  if (params.category === 'entry' && levels.length === 0) {
    conds.push(
      or(
        inArray(jobs.experienceLevel, ['ENTRY', 'INTERNSHIP', 'APPRENTICESHIP']),
        ilike(jobs.title, '%entry%'),
        ilike(jobs.title, '%junior%'),
        ilike(jobs.title, '%graduate%'),
        ilike(jobs.title, '%trainee%'),
      )!,
    );
  } else if (params.category === 'no-experience') {
    conds.push(
      or(
        and(inArray(jobs.experienceLevel, ['ENTRY', 'INTERNSHIP', 'APPRENTICESHIP']), lte(jobs.minYears, 0))!,
        ilike(jobs.title, '%no experience%'),
        ilike(jobs.title, '%intern%'),
        ilike(jobs.title, '%apprentice%'),
        ilike(jobs.title, '%entry level%'),
      )!,
    );
  } else if (levels.length) {
    conds.push(inArray(jobs.experienceLevel, levels));
  }

  const education = params.education ?? [];
  if (params.noDegree) {
    conds.push(inArray(jobs.educationRequirement, ['NONE', 'HIGH_SCHOOL']));
  } else if (education.length) {
    conds.push(inArray(jobs.educationRequirement, education));
  }

  if (params.industries?.length) conds.push(inArray(jobs.industry, params.industries));
  if (params.source) conds.push(eq(jobs.source, params.source));
  if (params.country) {
    const country = COUNTRY_OPTIONS.find((c) => c.value === params.country?.toLowerCase());
    if (country) conds.push(sql`${jobs.location} ~* ${country.pattern}`);
  }
  if (params.currency) conds.push(eq(jobs.salaryCurrency, params.currency.toUpperCase()));
  if (params.company) conds.push(ilike(jobs.companyName, `%${escapeLike(params.company)}%`));
  if (params.remoteScope && isRemoteScope(params.remoteScope)) conds.push(eq(jobs.remoteScope, params.remoteScope));

  if (params.category === 'remote' && wp !== 'REMOTE') {
    conds.push(or(eq(jobs.isRemote, true), eq(jobs.workplaceType, 'REMOTE'))!);
  }

  if (params.workplace === 'REMOTE' && location) {
    // A remote search with a location means "remote roles open to that location".
  }

  if (params.minSalaryAnnual && params.minSalaryAnnual > 0) {
    conds.push(sql`coalesce(${jobs.salaryAnnualUsdMax}, ${jobs.salaryAnnualUsdMin}, 0) >= ${params.minSalaryAnnual}`);
  }
  if (params.category === 'high-paying') {
    const threshold = params.minSalaryAnnual && params.minSalaryAnnual > 0 ? params.minSalaryAnnual : 70000;
    conds.push(sql`coalesce(${jobs.salaryAnnualUsdMax}, ${jobs.salaryAnnualUsdMin}, 0) >= ${threshold}`);
  }
  if (params.postedDays && params.postedDays > 0) {
    const cutoff = new Date(Date.now() - params.postedDays * 86400000);
    conds.push(sql`coalesce(${jobs.postedAt}, ${jobs.discoveredAt}) >= ${cutoff}`);
  }

  if (params.category === 'skills' && profile && isProfileMatchable(profile)) {
    const skills = [...profile.skills, ...profile.technicalSkills, ...profile.professionalSkills].slice(0, 5);
    if (skills.length) {
      const skillConds = skills.map((skill) => {
        const like = `%${escapeLike(skill)}%`;
        return or(ilike(jobs.title, like), sql`${jobs.skillsRequired}::text ilike ${like}`, sql`${jobs.skillsPreferred}::text ilike ${like}`, ilike(jobs.description, like));
      });
      conds.push(or(...skillConds)!);
    }
  }

  return and(...conds);
}

export async function attachUserState(items: JobWithMatch[], userId: string | null | undefined): Promise<JobWithMatch[]> {
  if (!userId || items.length === 0) return items;
  const db = await getDb();
  const ids = items.map((j) => j.id);
  const [saved, apps] = await Promise.all([
    db.select({ jobId: savedJobs.jobId }).from(savedJobs).where(and(eq(savedJobs.userId, userId), inArray(savedJobs.jobId, ids))),
    db.select({ jobId: applications.jobId, status: applications.status }).from(applications).where(and(eq(applications.userId, userId), inArray(applications.jobId, ids))),
  ]);
  const savedSet = new Set(saved.map((s) => s.jobId));
  const appMap = new Map(apps.map((a) => [a.jobId, a.status as ApplicationStatus]));
  return items.map((job) => ({
    ...job,
    saved: savedSet.has(job.id),
    applicationStatus: appMap.get(job.id) ?? null,
  }));
}

function addMatch(job: JobRecord, profile?: UserProfile | null): JobWithMatch {
  if (!profile) return { ...job };
  const match = scoreJob(profile, job);
  return { ...job, match };
}

/**
 * Search active jobs. Text search uses indexed, parameterized SQL filters and
 * each result is ranked only from real listing and profile data.
 */
export async function searchJobs(params: JobSearchParams, user?: PublicUser | null): Promise<JobSearchResult> {
  const db = await getDb();
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.max(1, Math.min(48, params.limit ?? 12));
  const profile = user && user.role !== 'EMPLOYER' ? user.profile : null;
  const canMatch = Boolean(profile && isProfileMatchable(profile));
  const where = buildWhere(params, profile);
  const sort: JobSort = params.sort === 'match' && canMatch ? 'match' : params.sort === 'salary' ? 'salary' : 'recent';

  if (sort === 'match') {
    const rows = await db.select().from(jobs).where(where).orderBy(desc(jobs.discoveredAt)).limit(900);
    let items = jobRowsToRecords(rows).map((j) => addMatch(j, profile));
    if (params.category === 'may-qualify') {
      items = items.filter((j) => {
        if (!j.match) return false;
        const skillsPct = j.match.breakdown.skills;
        return j.match.score >= 45 && j.match.matchedSkills.length >= 1 && (skillsPct == null || skillsPct >= 25);
      });
    } else if (params.category === 'skills') {
      items = items.filter((j) => j.match && j.match.matchedSkills.length >= 2);
    } else if (params.category === 'best') {
      items = items.filter((j) => j.match && j.match.score >= 35);
    }
    items.sort((a, b) => (b.match?.score ?? -1) - (a.match?.score ?? -1) || new Date(b.discoveredAt).getTime() - new Date(a.discoveredAt).getTime());
    const total = items.length;
    const paged = items.slice((page - 1) * limit, page * limit);
    const withState = await attachUserState(paged, user?.id);
    return { jobs: withState, total, page, pages: Math.max(1, Math.ceil(total / limit)), sort, profileUsed: canMatch };
  }

  let orderBy: SQL[];
  if (sort === 'salary') {
    orderBy = [sql`coalesce(${jobs.salaryAnnualUsdMax}, ${jobs.salaryAnnualUsdMin}, 0) desc`, desc(jobs.discoveredAt)];
  } else {
    orderBy = [sql`coalesce(${jobs.postedAt}, ${jobs.discoveredAt}) desc`, desc(jobs.discoveredAt)];
  }
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(jobs).where(where);
  const total = countRows[0]?.count ?? 0;
  const rows = await db
    .select()
    .from(jobs)
    .where(where)
    .orderBy(...orderBy)
    .limit(limit)
    .offset((page - 1) * limit);
  let items = jobRowsToRecords(rows).map((j) => addMatch(j, profile));
  if (params.category === 'may-qualify') {
    items = items.filter((j) => {
      if (!j.match) return false;
      const skillsPct = j.match.breakdown.skills;
      return j.match.score >= 45 && j.match.matchedSkills.length >= 1 && (skillsPct == null || skillsPct >= 25);
    });
  }
  if (params.category === 'skills') items = items.filter((j) => j.match && j.match.matchedSkills.length >= 1);
  const withState = await attachUserState(items, user?.id);
  return { jobs: withState, total: params.category === 'may-qualify' || params.category === 'skills' ? items.length : total, page, pages: Math.max(1, Math.ceil((params.category === 'may-qualify' || params.category === 'skills' ? items.length : total) / limit)), sort, profileUsed: canMatch };
}

export async function getJobById(id: string, user?: PublicUser | null): Promise<{ job: JobWithMatch; company: CompanyTableRow | null } | null> {
  const db = await getDb();
  const rows = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
  const row = rows[0];
  if (!row) return null;
  const isOwner = Boolean(user && row.employerId && (await db.select({ id: companies.id }).from(companies).where(and(eq(companies.id, row.employerId), eq(companies.userId, user.id))).limit(1))[0]);
  if (row.status === 'REMOVED' && user?.role !== 'ADMIN' && !isOwner) return null;
  const record = jobRowToRecord(row);
  const profile = user && user.role !== 'EMPLOYER' ? user.profile : null;
  const withMatch = addMatch(record, profile);
  const [state] = await attachUserState([withMatch], user?.id);
  let company: CompanyTableRow | null = null;
  if (row.employerId) {
    const c = await db.select().from(companies).where(eq(companies.id, row.employerId)).limit(1);
    company = c[0] ?? null;
  }
  return { job: state ?? withMatch, company };
}

export async function getJobFacets(): Promise<JobFacets> {
  const cached = await cacheGet<JobFacets>('facets:active');
  if (cached) return cached;
  const db = await getDb();
  const active = and(eq(jobs.status, 'ACTIVE'), eq(jobs.isActive, true));
  const [sources, industries, types, totals, comps, locs, currencies] = await Promise.all([
    db.select({ value: jobs.source, count: sql<number>`count(*)::int` }).from(jobs).where(active).groupBy(jobs.source).orderBy(desc(sql`count(*)`)),
    db.select({ value: jobs.industry, count: sql<number>`count(*)::int` }).from(jobs).where(active).groupBy(jobs.industry).orderBy(desc(sql`count(*)`)).limit(20),
    db.select({ value: jobs.employmentType, count: sql<number>`count(*)::int` }).from(jobs).where(active).groupBy(jobs.employmentType).orderBy(desc(sql`count(*)`)),
    db.select({ count: sql<number>`count(*)::int` }).from(jobs).where(active),
    db.select({ count: sql<number>`count(distinct ${jobs.companyName})::int` }).from(jobs).where(active),
    db.select({ count: sql<number>`count(distinct ${jobs.location})::int` }).from(jobs).where(active),
    db.select({ value: jobs.salaryCurrency, count: sql<number>`count(*)::int` }).from(jobs).where(active).groupBy(jobs.salaryCurrency).orderBy(desc(sql`count(*)`)).limit(20),
  ]);
  const facets: JobFacets = {
    sources: sources.filter((s) => s.value),
    industries: industries.filter((i) => i.value && i.value !== 'General'),
    employmentTypes: types,
    totalActive: totals[0]?.count ?? 0,
    companies: comps[0]?.count ?? 0,
    countries: locs[0]?.count ?? 0,
    currencies: currencies.filter((c): c is { value: string; count: number } => Boolean(c.value)),
  };
  await cacheSet('facets:active', facets, 300);
  return facets;
}

export interface FeedResult {
  jobs: JobWithMatch[];
  profileUsed: boolean;
  message?: string;
}

export async function getFeed(user: PublicUser, category: FeedCategoryId, limit = 9): Promise<FeedResult> {
  const p = user.profile;
  const canMatch = isProfileMatchable(p);
  const base: JobSearchParams = { sort: canMatch ? 'match' : 'recent', limit, page: 1 };
  switch (category) {
    case 'best':
      if (!canMatch) return { jobs: [], profileUsed: false, message: 'Add your resume or skills to unlock personalized best matches.' };
      return { jobs: (await searchJobs({ ...base, category: 'best' }, user)).jobs, profileUsed: true };
    case 'recent':
      return { jobs: (await searchJobs({ ...base, sort: 'recent' }, user)).jobs, profileUsed: canMatch };
    case 'near': {
      const place = p.location || user.location || p.preferredLocations[0] || '';
      if (!place) return { jobs: [], profileUsed: canMatch, message: 'Add your location in Settings or Profile to see jobs near you.' };
      const nearResult = await searchJobs({ ...base, location: place }, user);
      return {
        jobs: nearResult.jobs,
        profileUsed: canMatch,
        message: nearResult.jobs.length === 0 ? `No active listings near ${place} right now. Try Remote Opportunities or broaden your location.` : undefined,
      };
    }
    case 'remote':
      return { jobs: (await searchJobs({ ...base, workplace: 'REMOTE' }, user)).jobs, profileUsed: canMatch };
    case 'entry':
      return { jobs: (await searchJobs({ ...base, category: 'entry' }, user)).jobs, profileUsed: canMatch };
    case 'no-experience':
      return { jobs: (await searchJobs({ ...base, category: 'no-experience' }, user)).jobs, profileUsed: canMatch };
    case 'internships':
      return { jobs: (await searchJobs({ ...base, category: 'internships' }, user)).jobs, profileUsed: canMatch };
    case 'apprenticeships':
      return { jobs: (await searchJobs({ ...base, category: 'apprenticeships' }, user)).jobs, profileUsed: canMatch };
    case 'high-paying':
      return { jobs: (await searchJobs({ ...base, sort: 'salary', category: 'high-paying', minSalaryAnnual: 70000 }, user)).jobs, profileUsed: canMatch };
    case 'skills':
      if (!canMatch) return { jobs: [], profileUsed: false, message: 'Add skills to your profile to see jobs based on your skills.' };
      return { jobs: (await searchJobs({ ...base, category: 'skills', limit: Math.max(limit * 3, 24) }, user)).jobs.slice(0, limit), profileUsed: true };
    case 'may-qualify':
      if (!canMatch) return { jobs: [], profileUsed: false, message: 'Add your resume or skills to see jobs you may qualify for.' };
      return { jobs: (await searchJobs({ ...base, category: 'may-qualify', limit }, user)).jobs.slice(0, limit), profileUsed: true };
    default:
      return { jobs: (await searchJobs({ ...base, sort: 'recent' }, user)).jobs, profileUsed: canMatch };
  }
}

export async function getLandingStats(): Promise<{ activeJobs: number; companies: number; sources: number; locations: number }> {
  const cached = await cacheGet<{ activeJobs: number; companies: number; sources: number; locations: number }>('facets:stats');
  if (cached) return cached;
  const f = await getJobFacets();
  const stats = { activeJobs: f.totalActive, companies: f.companies, sources: f.sources.length, locations: f.countries };
  await cacheSet('facets:stats', stats, 300);
  return stats;
}

export type { JobMatch };
