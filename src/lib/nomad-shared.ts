import type { JobSearchParams } from './jobs/search';
import type { RemoteScope } from './types';
import { REMOTE_SCOPE_LABELS, isRemoteScope, isValidRemoteTimeZone } from './remote-prefs';
import { COUNTRY_OPTIONS } from './countries';
import { companyKey, companySlug } from './company';

export { companyKey, companySlug };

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
  company: string;
  scope: '' | RemoteScope;
  country: string;
  currency: string;
  /** Applicant's country for the "Work from my country" check. */
  workFrom: string;
  /** Time zone (UTC+N) for listings that mention a nearby time zone. */
  timeZone: string;
  employmentTypes: string[];
  experienceLevels: string[];
  education: string[];
  minSalaryAnnual: number | null;
  postedDays: number | null;
  sort: 'recent' | 'match' | 'salary';
  page: number;
  limit: number;
}

export interface NomadSourceHealth {
  source: string;
  name: string;
  count: number;
  lastRunAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  stale: boolean;
}

export interface NomadWeeklySummary {
  newThisWeek: number;
  newWithPay: number;
  newToday: number;
  topCompanies: Array<{ name: string; count: number }>;
  topSkills: Array<{ skill: string; count: number }>;
  topSources: Array<{ source: string; name: string; count: number }>;
}

export interface NomadOverview {
  totalActive: number;
  remoteActive: number;
  remoteSharePct: number;
  newThisWeek: number;
  newToday: number;
  /** Last time an active remote listing was checked at its source. */
  lastUpdatedAt: string | null;
  /** Last finished successful discovery run. */
  lastSyncAt: string | null;
  sourceHealth: NomadSourceHealth[];
  withPay: number;
  medianMin: number | null;
  medianMax: number | null;
  topCompanies: Array<{ name: string; count: number }>;
  topSkills: Array<{ skill: string; count: number }>;
  topSources: Array<{ source: string; name: string; count: number }>;
  topCurrencies: Array<{ currency: string; count: number }>;
  scopeCounts: Record<RemoteScope, number>;
  generatedAt: string;
}

export interface NomadSkillGap {
  hasSkills: boolean;
  total: number;
  covered: number;
  coveragePct: number;
  matched: Array<{ skill: string; count: number }>;
  missing: Array<{ skill: string; count: number }>;
}

export interface NomadRemotePreferences {
  remoteOnly: boolean;
  remoteRegion: string;
  remoteTimeZone: string;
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

/** Switch category while keeping the user's keyword, region text, company, scope, country, currency, date filter, and page size. */
export function applyNomadCategory(category: NomadCategoryId, base?: Partial<NomadFilters>): NomadFilters {
  const defaults = nomadCategoryDefaults(category);
  const posted =
    base?.postedDays != null && Number.isFinite(base.postedDays) && base.postedDays > 0
      ? Math.max(1, Math.min(365, Math.round(base.postedDays)))
      : null;
  const limit = Math.max(1, Math.min(NOMAD_MAX_LIMIT, Math.round(Number(base?.limit) || NOMAD_DEFAULT_LIMIT)));
  const scope = isRemoteScope(base?.scope) ? base!.scope! : '';
  return {
    category,
    q: (base?.q ?? '').trim().slice(0, 120),
    location: (base?.location ?? '').trim().slice(0, 100),
    company: (base?.company ?? '').trim().slice(0, 100),
    scope,
    country: (base?.country ?? '').trim().toLowerCase().slice(0, 12),
    currency: (base?.currency ?? '').trim().toUpperCase().slice(0, 3),
    workFrom: COUNTRY_OPTIONS.some((c) => c.value === (base?.workFrom ?? '').trim().toLowerCase()) ? (base!.workFrom ?? '').trim().toLowerCase() : '',
    timeZone: (base?.timeZone ?? '').trim() && isValidRemoteTimeZone((base!.timeZone ?? '').trim()) ? (base!.timeZone ?? '').trim() : '',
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
  const salary =
    filters.minSalaryAnnual != null && Number.isFinite(filters.minSalaryAnnual) && filters.minSalaryAnnual > 0
      ? Math.round(filters.minSalaryAnnual)
      : null;
  const posted = filters.postedDays != null && Number.isFinite(filters.postedDays) && filters.postedDays > 0 ? Math.round(filters.postedDays) : null;
  const currencyRaw = (filters.currency ?? '').trim().toUpperCase();
  return {
    q: (filters.q ?? '').trim().slice(0, 120),
    location: (filters.location ?? '').trim().slice(0, 100),
    workplace: 'REMOTE',
    employmentTypes: cleanList(filters.employmentTypes, EMPLOYMENT_TYPES),
    experienceLevels: cleanList(filters.experienceLevels, LEVELS),
    education: cleanList(filters.education, EDUCATION),
    industries: [],
    source: '',
    country: (filters.country ?? '').trim().toLowerCase().slice(0, 12),
    currency: /^[A-Z]{3}$/.test(currencyRaw) ? currencyRaw : '',
    company: (filters.company ?? '').trim().slice(0, 100),
    remoteScope: isRemoteScope(filters.scope) ? filters.scope : '',
    workFrom: COUNTRY_OPTIONS.some((c) => c.value === (filters.workFrom ?? '').trim().toLowerCase()) ? (filters.workFrom ?? '').trim().toLowerCase() : '',
    timeZone: (filters.timeZone ?? '').trim() && isValidRemoteTimeZone((filters.timeZone ?? '').trim()) ? (filters.timeZone ?? '').trim() : '',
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
  if (filters.company) sp.set('company', filters.company);
  if (isRemoteScope(filters.scope)) sp.set('scope', filters.scope);
  if (filters.country) sp.set('country', filters.country);
  if (filters.currency) sp.set('currency', filters.currency);
  if (filters.workFrom) sp.set('workFrom', filters.workFrom);
  if (filters.timeZone) sp.set('tz', filters.timeZone);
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

const ALERT_CATEGORY_LABELS: Record<NomadCategoryId, string> = {
  all: 'All remote jobs',
  best: 'Remote jobs for me',
  'high-paying': 'High-paying remote jobs',
  entry: 'Entry-level remote jobs',
  flexible: 'Flexible remote jobs',
  'no-degree': 'Remote jobs with no degree needed',
};

/** Auto-generated name for a one-click remote alert. */
export function nomadAlertName(filters: NomadFilters): string {
  const parts = [ALERT_CATEGORY_LABELS[filters.category] ?? 'Remote jobs'];
  if (filters.q) parts.push(`“${filters.q.slice(0, 30)}”`);
  if (filters.company) parts.push(`at ${filters.company.slice(0, 30)}`);
  if (isRemoteScope(filters.scope)) parts.push(REMOTE_SCOPE_LABELS[filters.scope]);
  if (filters.country) parts.push(`in ${filters.country.toUpperCase()}`);
  if (filters.workFrom) parts.push(`from ${filters.workFrom.toUpperCase()}`);
  if (filters.timeZone) parts.push(`time zone ${filters.timeZone}`);
  if (filters.currency) parts.push(`paid in ${filters.currency}`);
  if (filters.postedDays) parts.push(`last ${filters.postedDays}d`);
  return parts.join(' · ').slice(0, 80);
}

/** Saved-search params for a remote-only search. Workplace is always REMOTE. */
export function nomadSavedSearchParams(filters: NomadFilters) {
  return {
    q: filters.q ?? '',
    location: filters.location ?? '',
    workplace: 'REMOTE' as const,
    employmentTypes: filters.employmentTypes ?? [],
    experienceLevels: filters.experienceLevels ?? [],
    education: filters.education ?? [],
    industries: [],
    source: '',
    country: filters.country ?? '',
    currency: filters.currency ?? '',
    company: filters.company ?? '',
    remoteScope: isRemoteScope(filters.scope) ? filters.scope : '',
    workFrom: COUNTRY_OPTIONS.some((c) => c.value === (filters.workFrom ?? '').trim().toLowerCase()) ? (filters.workFrom ?? '').trim().toLowerCase() : '',
    timeZone: (filters.timeZone ?? '').trim() && isValidRemoteTimeZone((filters.timeZone ?? '').trim()) ? (filters.timeZone ?? '').trim() : '',
    minSalaryAnnual: filters.minSalaryAnnual ?? null,
    postedDays: filters.postedDays ?? null,
    sort: filters.sort ?? 'recent',
    category: '',
  };
}
