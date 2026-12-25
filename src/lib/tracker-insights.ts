import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications } from '@/db/schema';
import {
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABELS,
  type ApplicationStatus,
} from '@/lib/types';

export interface TrackerSourceInsight {
  source: string;
  label: string;
  total: number;
  submitted: number;
  heardBack: number;
  interviews: number;
  offers: number;
  responseRate: number;
  interviewRate: number;
}

export interface TrackerStageInsight {
  status: ApplicationStatus;
  label: string;
  count: number;
}

export interface TrackerInsights {
  total: number;
  saved: number;
  submitted: number;
  active: number;
  heardBack: number;
  interviews: number;
  offers: number;
  hired: number;
  rejected: number;
  /** Share of submitted applications that moved past "Applied" to any later stage, including rejections. */
  responseRate: number;
  /** Share of submitted applications that reached interview stage, offer, or hire. */
  interviewRate: number;
  /** Share of submitted applications with an offer or hire. */
  offerRate: number;
  /** Average days from applying to the latest update, for applications at interview stage or later. */
  averageDaysToResponse: number | null;
  averageDaysSample: number;
  bySource: TrackerSourceInsight[];
  byStage: TrackerStageInsight[];
  hasData: boolean;
  hasSubmitted: boolean;
  methodology: string[];
}

const SAVED_STATUSES = new Set<string>(['SAVED', 'PLANNING']);
const HEARD_BACK_STATUSES = new Set<string>(['INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFER', 'HIRED', 'REJECTED']);
const INTERVIEW_STATUSES = new Set<string>(['INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFER', 'HIRED']);
const OFFER_STATUSES = new Set<string>(['OFFER', 'HIRED']);
const ACTIVE_STATUSES = new Set<string>(['APPLIED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED']);

function rate(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

function sourceLabel(source: string): string {
  if (source === 'JOBVANTA') return 'JOBVANTA application';
  if (source === 'EXTERNAL') return 'External listing';
  return source || 'Other';
}

interface AppRow {
  status: string;
  source: string;
  appliedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Compute application tracker insights from the user's own tracker rows.
 * Every figure is derived from stored application data; no stage history is
 * stored, so time-based figures are explicitly labeled as estimates.
 */
export async function computeTrackerInsights(userId: string): Promise<TrackerInsights> {
  const db = await getDb();
  const rows = await db
    .select({
      status: applications.status,
      source: applications.source,
      appliedAt: applications.appliedAt,
      createdAt: applications.createdAt,
      updatedAt: applications.updatedAt,
    })
    .from(applications)
    .where(eq(applications.userId, userId));

  const typed: AppRow[] = rows.map((r) => ({
    status: r.status,
    source: r.source || 'OTHER',
    appliedAt: r.appliedAt,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));

  const total = typed.length;
  let saved = 0;
  let submitted = 0;
  let active = 0;
  let heardBack = 0;
  let interviews = 0;
  let offers = 0;
  let hired = 0;
  let rejected = 0;

  const stageCounts = new Map<string, number>();
  for (const row of typed) {
    stageCounts.set(row.status, (stageCounts.get(row.status) ?? 0) + 1);
    if (SAVED_STATUSES.has(row.status)) {
      saved += 1;
      continue;
    }
    submitted += 1;
    if (ACTIVE_STATUSES.has(row.status)) active += 1;
    if (HEARD_BACK_STATUSES.has(row.status)) heardBack += 1;
    if (INTERVIEW_STATUSES.has(row.status)) interviews += 1;
    if (OFFER_STATUSES.has(row.status)) offers += 1;
    if (row.status === 'HIRED') hired += 1;
    if (row.status === 'REJECTED') rejected += 1;
  }

  // Average days from applying to the latest update for interview-stage or later applications.
  let daySum = 0;
  let dayCount = 0;
  for (const row of typed) {
    if (!INTERVIEW_STATUSES.has(row.status)) continue;
    const start = row.appliedAt ?? row.createdAt;
    const startMs = start instanceof Date ? start.getTime() : new Date(start).getTime();
    const endMs = row.updatedAt instanceof Date ? row.updatedAt.getTime() : new Date(row.updatedAt).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;
    daySum += Math.max(0, (endMs - startMs) / 86400000);
    dayCount += 1;
  }
  const averageDaysToResponse = dayCount > 0 ? Math.round((daySum / dayCount) * 10) / 10 : null;

  // Per-source breakdown.
  const sourceMap = new Map<string, { total: number; submitted: number; heardBack: number; interviews: number; offers: number }>();
  for (const row of typed) {
    const key = row.source || 'OTHER';
    const entry = sourceMap.get(key) ?? { total: 0, submitted: 0, heardBack: 0, interviews: 0, offers: 0 };
    entry.total += 1;
    if (!SAVED_STATUSES.has(row.status)) {
      entry.submitted += 1;
      if (HEARD_BACK_STATUSES.has(row.status)) entry.heardBack += 1;
      if (INTERVIEW_STATUSES.has(row.status)) entry.interviews += 1;
      if (OFFER_STATUSES.has(row.status)) entry.offers += 1;
    }
    sourceMap.set(key, entry);
  }
  const bySource: TrackerSourceInsight[] = Array.from(sourceMap.entries())
    .map(([source, e]) => ({
      source,
      label: sourceLabel(source),
      total: e.total,
      submitted: e.submitted,
      heardBack: e.heardBack,
      interviews: e.interviews,
      offers: e.offers,
      responseRate: rate(e.heardBack, e.submitted),
      interviewRate: rate(e.interviews, e.submitted),
    }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));

  const byStage: TrackerStageInsight[] = APPLICATION_STATUSES.filter((status) => (stageCounts.get(status) ?? 0) > 0).map((status) => ({
    status,
    label: APPLICATION_STATUS_LABELS[status],
    count: stageCounts.get(status) ?? 0,
  }));

  return {
    total,
    saved,
    submitted,
    active,
    heardBack,
    interviews,
    offers,
    hired,
    rejected,
    responseRate: rate(heardBack, submitted),
    interviewRate: rate(interviews, submitted),
    offerRate: rate(offers, submitted),
    averageDaysToResponse,
    averageDaysSample: dayCount,
    bySource,
    byStage,
    hasData: total > 0,
    hasSubmitted: submitted > 0,
    methodology: [
      'Rates use submitted applications only (everything after Saved and Planning to Apply).',
      'Response rate counts applications that moved past Applied to any later stage, including rejections. Interview rate counts applications that reached an interview, offer, or hire.',
      'Average days to response measures days from applying to the latest update on applications at interview stage or later. Stage history is not stored, so treat it as an estimate.',
    ],
  };
}
