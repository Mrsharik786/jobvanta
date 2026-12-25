import type { JobSearchParams } from './jobs/search';

/**
 * Client-safe helpers and types for the Nomad Center (remote-only hub).
 * Nothing here touches the database or server-only modules.
 */

export const NOMAD_CATEGORY_IDS = ['all', 'best', 'high-paying', 'entry', 'flexible', 'no-degree'] as const;
export type NomadCategoryId = (typeof NOMAD_CATEGORY_IDS)[number];

export const NOMAD_DEFAULT_LIMIT = 12;
export const NOMAD_MAX_LIMIT = 24;
export const NOMAD_HIGH_PAY_MIN = 70000;

export interface NomadFilters {
  category: NomadCategoryId;
  q: string;
  location: string;
  employmentTypes: string[];
  experienceLevels: string[];
  education: string[];
  minSalaryAnnual: number | null;
  postedDays: number | null;
  sort: 'recent' | 'match' | 'salary';
  page: number;
  limit: number;
}

export interface NomadOverview {
  totalActive: number;
  remoteActive: number;
  remoteSharePct: number;
  newThisWeek: number;
  withPay: number;
  medianMin: number | null;
  medianMax: number | null;
  topCompanies: Array<{ name: string; count: number }>;
  topSkills: Array<{ skill: string; count: number }>;
  topSources: Array<{ source: string; name: string; count: number }>;
  generatedAt: string;
}

const EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'FREELANCE', 'INTERNSHIP', 'APPRENTICESHIP', 'TEMPORARY', 'VOLUNTEER', 'OTHER'];
const LEVELS = ['ENTRY', 'MID', 'SENIOR', 'LEAD', 'EXECUTIVE', 'INTERNSHIP', 'APPRENTICESHIP', 'UNKNOWN'];
const EDUCATION = ['NONE', 'HIGH_SCHOOL', 'ASSOCIATE', 'BACHELOR', 'MASTER', 'DOCTORATE', 'UNKNOWN'];

export function isNomadCategory(value: unknown): value is NomadCategoryId {
  return typeof value === 'string' && (NOMAD_CATEGORY_IDS as readonly string[]).includes(value);
}

/** Category presets are plain job filters, so they use only real listing data. */
export function nomadCategoryDefaults(category: NomadCategoryId): Pick<NomadFilters, 'employmentTypes' | 'experienceLevels' | 'education' | 'minSalaryAnnual' | 'sort'> {
  switch (category) {
    case 'best':
      return { employmentTypes: [], experienceLevels: [], education: [], minSalaryAnnual: null, sort: 'match' };
    case 'high-paying':
      return { employmentTypes: [], experienceLevels: [], education: [], minSalaryAnnual: NOMAD_HIGH_PAY_MIN, sort: 'salary' };
    case 'entry':
      return { employmentTypes: [], experienceLevels: ['ENTRY', 'INTERNSHIP', 'APPRENTICESHIP'], education: [], minSalaryAnnual: null, sort: 'recent' };
    case 'flexible':
      return { employmentTypes: ['PART_TIME', 'CONTRACT', 'FREELANCE', 'TEMPORARY', 'VOLUNTEER'], experienceLevels: [], education: [], minSalaryAnnual: null, sort: 'recent' };
    case 'no-degree':
      return { employmentTypes: [], experienceLevels: [], education: ['NONE', 'HIGH_SCHOOL'], minSalaryAnnual: null, sort: 'recent' };
    case 'all':
    default:
      return { employmentTypes: [], experienceLevels: [], education: [], minSalaryAnnual: null, sort: 'recent' };
  }
}

/** Switch category while keeping the user's keyword, region text, date filter, and page size. */
export function applyNomadCategory(category: NomadCategoryId, base?: Partial<NomadFilters>): NomadFilters {
  const defaults = nomadCategoryDefaults(category);
  const posted = base?.postedDays != null && Number.isFinite(base.postedDays) && base.postedDays > 0 ? Math.max(1, Math.min(365, Math.round(base.postedDays))) : null;
  const limit = Math.max(1, Math.min(NOMAD_MAX_LIMIT, Math.round(Number(base?.limit) || NOMAD_DEFAULT_LIMIT)));
  return {
    category,
    q: (base?.q ?? '').trim().slice(0, 120),
    location: (base?.location ?? '').trim().slice(0, 100),
    employmentTypes: defaults.employmentTypes,
    experienceLevels: defaults.experienceLevels,
    education: defaults.education,
    minSalaryAnnual: defaults.minSalaryAnnual,
    postedDays: posted,
    sort: defaults.sort,
    page: 1,
    limit,
  };
}

function cleanList(values: string[] | undefined, allowed: string[]): string[] {
  return Array.from(
    new Set(
      (values ?? [])
        .map((value) => String(value).trim().toUpperCase())
        .filter((value) => allowed.includes(value)),
    ),
  ).slice(0, 12);
}

/**
 * Convert Nomad filters into job search parameters. The workplace is always
 * REMOTE and the category is always blank, so the Nomad Center can never show
 * hybrid or on-site jobs, whatever the caller passes in.
 */
export function buildNomadSearchParams(filters: NomadFilters): JobSearchParams {
  const page = Math.max(1, Math.round(Number(filters.page) || 1));
  const limit = Math.max(1, Math.min(NOMAD_MAX_LIMIT, Math.round(Number(filters.limit) || NOMAD_DEFAULT_LIMIT)));
  const sort: JobSearchParams['sort'] = filters.sort === 'match' ? 'match' : filters.sort === 'salary' ? 'salary' : 'recent';
  const salary = filters.minSalaryAnnual != null && Number.isFinite(filters.minSalaryAnnual) && filters.minSalaryAnnual > 0 ? Math.round(filters.minSalaryAnnual) : null;
  const posted = filters.postedDays != null && Number.isFinite(filters.postedDays) && filters.postedDays > 0 ? Math.round(filters.postedDays) : null;
  return {
    q: (filters.q ?? '').trim().slice(0, 120),
    location: (filters.location ?? '').trim().slice(0, 100),
    workplace: 'REMOTE',
    employmentTypes: cleanList(filters.employmentTypes, EMPLOYMENT_TYPES),
    experienceLevels: cleanList(filters.experienceLevels, LEVELS),
    education: cleanList(filters.education, EDUCATION),
    industries: [],
    source: '',
    country: '',
    currency: '',
    minSalaryAnnual: salary,
    postedDays: posted,
    sort,
    page,
    limit,
    category: '',
  };
}

/** URL query string for /nomad and /api/nomad/jobs. */
export function nomadQueryString(filters: NomadFilters): string {
  const sp = new URLSearchParams();
  if (filters.category && filters.category !== 'all') sp.set('category', filters.category);
  if (filters.q) sp.set('q', filters.q);
  if (filters.location) sp.set('location', filters.location);
  if (filters.employmentTypes.length) sp.set('type', filters.employmentTypes.join(','));
  if (filters.experienceLevels.length) sp.set('level', filters.experienceLevels.join(','));
  if (filters.education.length) sp.set('education', filters.education.join(','));
  if (filters.minSalaryAnnual) sp.set('minSalary', String(filters.minSalaryAnnual));
  if (filters.postedDays) sp.set('posted', String(filters.postedDays));
  if (filters.sort) sp.set('sort', filters.sort);
  if (filters.page > 1) sp.set('page', String(filters.page));
  if (filters.limit !== NOMAD_DEFAULT_LIMIT) sp.set('limit', String(filters.limit));
  return sp.toString();
}
