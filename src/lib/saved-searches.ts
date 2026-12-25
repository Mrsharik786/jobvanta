import { z } from 'zod';
import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { savedSearches } from '@/db/schema';
import { ApiError } from '@/lib/errors';
import {
  COUNTRY_OPTIONS,
  FEED_CATEGORY_IDS,
  countryLabel,
  paramsToQueryString,
  type FeedCategoryId,
  type JobSearchParams,
} from '@/lib/jobs/search';
import { REMOTE_SCOPE_LABELS, isValidRemoteTimeZone } from '@/lib/remote-prefs';
import { EDUCATION_LABELS, EMPLOYMENT_TYPE_LABELS, EXPERIENCE_LABELS, SOURCE_LABELS } from '@/lib/utils';
import type { RemoteScope } from '@/lib/types';

export const MAX_SAVED_SEARCHES = 30;

const EMPLOYMENT_VALUES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'FREELANCE', 'INTERNSHIP', 'APPRENTICESHIP', 'TEMPORARY', 'VOLUNTEER', 'OTHER'] as const;
const LEVEL_VALUES = ['ENTRY', 'MID', 'SENIOR', 'LEAD', 'EXECUTIVE', 'INTERNSHIP', 'APPRENTICESHIP', 'UNKNOWN'] as const;
const EDUCATION_VALUES = ['NONE', 'HIGH_SCHOOL', 'ASSOCIATE', 'BACHELOR', 'MASTER', 'DOCTORATE', 'UNKNOWN'] as const;

const CATEGORY_LABELS: Record<string, string> = {
  best: 'Best matches',
  recent: 'Recent jobs',
  near: 'Near me',
  remote: 'Remote',
  entry: 'Entry-level',
  'no-experience': 'No experience required',
  internships: 'Internships',
  apprenticeships: 'Apprenticeships',
  'high-paying': 'High-paying',
  skills: 'Matching my skills',
  'may-qualify': 'Jobs I may qualify for',
};

const WORKPLACE_LABELS: Record<string, string> = {
  REMOTE: 'Remote',
  HYBRID: 'Hybrid',
  ONSITE: 'On-site',
};

/** Whitelisted saved-search filters. Only these keys are stored. */
export const savedSearchParamsSchema = z.object({
  q: z.string().trim().max(120).optional(),
  location: z.string().trim().max(100).optional(),
  workplace: z.enum(['', 'REMOTE', 'HYBRID', 'ONSITE']).optional(),
  employmentTypes: z.array(z.enum(EMPLOYMENT_VALUES)).max(10).optional(),
  experienceLevels: z.array(z.enum(LEVEL_VALUES)).max(10).optional(),
  education: z.array(z.enum(EDUCATION_VALUES)).max(10).optional(),
  industries: z.array(z.string().trim().min(1).max(100)).max(10).optional(),
  source: z.string().trim().max(60).optional(),
  country: z
    .string()
    .trim()
    .toLowerCase()
    .max(12)
    .refine((v) => v === '' || COUNTRY_OPTIONS.some((c) => c.value === v), { message: 'Unknown country filter.' })
    .optional(),
  currency: z
    .union([z.literal(''), z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Use a 3-letter currency code.')])
    .optional(),
  company: z.string().trim().max(100).optional(),
  remoteScope: z.union([z.enum(['WORLDWIDE', 'REGION', 'COUNTRY', 'UNKNOWN']), z.literal('')]).optional(),
  workFrom: z
    .string()
    .trim()
    .toLowerCase()
    .max(12)
    .refine((v) => v === '' || COUNTRY_OPTIONS.some((c) => c.value === v), { message: 'Unknown work-from country.' })
    .optional(),
  timeZone: z
    .string()
    .trim()
    .refine((v) => v === '' || isValidRemoteTimeZone(v), { message: 'Unknown time zone.' })
    .optional(),
  minSalaryAnnual: z.number().int().min(0).max(10000000).nullable().optional(),
  postedDays: z.number().int().min(0).max(365).nullable().optional(),
  sort: z.enum(['recent', 'match', 'salary']).optional(),
  category: z.union([z.enum(FEED_CATEGORY_IDS), z.literal('')]).optional(),
});

export type SavedSearchFilters = {
  q: string;
  location: string;
  workplace: '' | 'REMOTE' | 'HYBRID' | 'ONSITE';
  employmentTypes: string[];
  experienceLevels: string[];
  education: string[];
  industries: string[];
  source: string;
  country: string;
  currency: string;
  company: string;
  remoteScope: RemoteScope | '';
  workFrom: string;
  timeZone: string;
  minSalaryAnnual: number | null;
  postedDays: number | null;
  sort: 'recent' | 'match' | 'salary';
  category: FeedCategoryId | '';
};

export const savedSearchCreateSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name for this search.').max(80, 'Keep the name under 80 characters.'),
  params: savedSearchParamsSchema.default({}),
  alertsEnabled: z.boolean().optional(),
});

export const savedSearchUpdateSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name for this search.').max(80, 'Keep the name under 80 characters.').optional(),
  params: savedSearchParamsSchema.optional(),
  alertsEnabled: z.boolean().optional(),
});

type ParsedParams = z.infer<typeof savedSearchParamsSchema>;

function normalizeParsed(p: ParsedParams): SavedSearchFilters {
  return {
    q: p.q ?? '',
    location: p.location ?? '',
    workplace: p.workplace ?? '',
    employmentTypes: p.employmentTypes ?? [],
    experienceLevels: p.experienceLevels ?? [],
    education: p.education ?? [],
    industries: p.industries ?? [],
    source: p.source ?? '',
    country: p.country ?? '',
    currency: p.currency ?? '',
    company: p.company ?? '',
    remoteScope: (p.remoteScope ?? '') as RemoteScope | '',
    workFrom: p.workFrom ?? '',
    timeZone: p.timeZone ?? '',
    minSalaryAnnual: p.minSalaryAnnual ?? null,
    postedDays: p.postedDays ?? null,
    sort: p.sort ?? 'recent',
    category: (p.category ?? '') as FeedCategoryId | '',
  };
}

/** Validate and fill defaults for saved-search filters. */
export function normalizeSavedSearchParams(input: unknown): SavedSearchFilters {
  return normalizeParsed(savedSearchParamsSchema.parse(input ?? {}));
}

function tryParseFilters(raw: unknown): SavedSearchFilters | null {
  const parsed = savedSearchParamsSchema.safeParse(raw && typeof raw === 'object' ? raw : {});
  if (!parsed.success) return null;
  return normalizeParsed(parsed.data);
}

/** Convert stored filters to the shape searchJobs/buildWhere use. */
export function savedSearchToSearchParams(filters: SavedSearchFilters): JobSearchParams {
  return { ...filters, page: 1, limit: 12 };
}

/** Human-readable filter labels for chips. */
export function describeSavedSearch(rawParams: unknown): string[] {
  const filters = tryParseFilters(rawParams);
  if (!filters) return ['All jobs'];
  const chips: string[] = [];
  if (filters.q) chips.push(`“${filters.q}”`);
  if (filters.location) chips.push(`Location: ${filters.location}`);
  if (filters.workplace) chips.push(WORKPLACE_LABELS[filters.workplace] ?? filters.workplace);
  for (const t of filters.employmentTypes) chips.push(EMPLOYMENT_TYPE_LABELS[t] ?? t);
  for (const l of filters.experienceLevels) chips.push(EXPERIENCE_LABELS[l] ?? l);
  for (const e of filters.education) chips.push(EDUCATION_LABELS[e] ?? e);
  for (const i of filters.industries) chips.push(`Industry: ${i}`);
  if (filters.source) chips.push(`Source: ${SOURCE_LABELS[filters.source] ?? filters.source}`);
  if (filters.country) chips.push(`Country: ${countryLabel(filters.country)}`);
  if (filters.currency) chips.push(`Paid in ${filters.currency}`);
  if (filters.company) chips.push(`Company: ${filters.company}`);
  if (filters.remoteScope) chips.push(`Remote eligibility: ${REMOTE_SCOPE_LABELS[filters.remoteScope] ?? filters.remoteScope}`);
  if (filters.workFrom) chips.push(`Can apply from ${countryLabel(filters.workFrom)}`);
  if (filters.timeZone) chips.push(`Time zone overlap: ${filters.timeZone} (±2h)`);
  if (filters.minSalaryAnnual && filters.minSalaryAnnual > 0) {
    chips.push(`Pay from $${filters.minSalaryAnnual.toLocaleString('en-US')} (USD-equivalent)`);
  }
  if (filters.postedDays && filters.postedDays > 0) {
    chips.push(`Posted in last ${filters.postedDays} day${filters.postedDays === 1 ? '' : 's'}`);
  }
  if (filters.category) chips.push(CATEGORY_LABELS[filters.category] ?? filters.category);
  const unique = Array.from(new Set(chips));
  return unique.length > 0 ? unique : ['All jobs'];
}

/** Link to run a saved search on the jobs page. */
export function savedSearchHref(rawParams: unknown): string {
  const filters = tryParseFilters(rawParams);
  if (!filters) return '/jobs';
  const { sort, ...rest } = savedSearchToSearchParams(filters);
  // Legacy saved searches without the newer keys still validate and convert.
  const qs = paramsToQueryString({ ...rest, sort: sort !== 'recent' ? sort : undefined });
  if (!qs) return '/jobs';
  if (qs === 'limit=12') return '/jobs';
  return `/jobs?${qs}`;
}

export interface SavedSearchDto {
  id: string;
  name: string;
  params: SavedSearchFilters;
  alertsEnabled: boolean;
  lastNotifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  chips: string[];
  href: string;
}

function toDto(row: typeof savedSearches.$inferSelect): SavedSearchDto {
  const filters = tryParseFilters(row.params) ?? normalizeSavedSearchParams({});
  return {
    id: row.id,
    name: row.name,
    params: filters,
    alertsEnabled: row.alertsEnabled,
    lastNotifiedAt: row.lastNotifiedAt ? row.lastNotifiedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    chips: describeSavedSearch(filters),
    href: savedSearchHref(filters),
  };
}

export async function listSavedSearches(userId: string): Promise<SavedSearchDto[]> {
  const db = await getDb();
  const rows = await db.select().from(savedSearches).where(eq(savedSearches.userId, userId)).orderBy(desc(savedSearches.createdAt));
  return rows.map(toDto);
}

export async function createSavedSearch(userId: string, input: z.infer<typeof savedSearchCreateSchema>): Promise<SavedSearchDto> {
  const db = await getDb();
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(savedSearches).where(eq(savedSearches.userId, userId));
  if ((countRows[0]?.count ?? 0) >= MAX_SAVED_SEARCHES) {
    throw new ApiError(400, `You can save up to ${MAX_SAVED_SEARCHES} searches. Delete one to add another.`, 'SAVED_SEARCH_LIMIT');
  }
  const filters = normalizeSavedSearchParams(input.params ?? {});
  const inserted = await db
    .insert(savedSearches)
    .values({
      userId,
      name: input.name.trim(),
      params: filters as unknown as Record<string, unknown>,
      alertsEnabled: input.alertsEnabled ?? true,
    })
    .returning();
  return toDto(inserted[0]!);
}

export async function updateSavedSearch(userId: string, id: string, input: z.infer<typeof savedSearchUpdateSchema>): Promise<SavedSearchDto> {
  const db = await getDb();
  const existing = await db.select().from(savedSearches).where(and(eq(savedSearches.id, id), eq(savedSearches.userId, userId))).limit(1);
  if (!existing[0]) throw new ApiError(404, 'Saved search not found.');
  const updates: Partial<typeof savedSearches.$inferInsert> = { updatedAt: new Date() };
  if (input.name !== undefined) updates.name = input.name.trim();
  if (input.alertsEnabled !== undefined) updates.alertsEnabled = input.alertsEnabled;
  if (input.params !== undefined) {
    updates.params = normalizeSavedSearchParams(input.params) as unknown as Record<string, unknown>;
  }
  const updated = await db
    .update(savedSearches)
    .set(updates)
    .where(and(eq(savedSearches.id, id), eq(savedSearches.userId, userId)))
    .returning();
  return toDto(updated[0]!);
}

export async function deleteSavedSearch(userId: string, id: string): Promise<void> {
  const db = await getDb();
  const removed = await db
    .delete(savedSearches)
    .where(and(eq(savedSearches.id, id), eq(savedSearches.userId, userId)))
    .returning({ id: savedSearches.id });
  if (!removed[0]) throw new ApiError(404, 'Saved search not found.');
}
