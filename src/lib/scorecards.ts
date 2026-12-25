import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import {
  applicationScorecards,
  applications,
  jobs,
  users,
  type ApplicationRow,
  type JobRow,
} from '@/db/schema';
import { ApiError } from './errors';
import { SCORECARD_RECOMMENDATIONS } from './scorecard-options';

export type ScorecardRow = typeof applicationScorecards.$inferSelect;

export const scorecardInputSchema = z.object({
  rating: z
    .number({ error: 'Choose a rating from 1 to 5.' })
    .int('Choose a rating from 1 to 5.')
    .min(1, 'Choose a rating from 1 to 5.')
    .max(5, 'Choose a rating from 1 to 5.'),
  recommendation: z.enum(SCORECARD_RECOMMENDATIONS),
  strengths: z.string().trim().max(2000, 'Keep strengths under 2000 characters.').optional().default(''),
  concerns: z.string().trim().max(2000, 'Keep concerns under 2000 characters.').optional().default(''),
});

export const shortlistInputSchema = z.object({
  shortlisted: z.boolean(),
});

export type ScorecardInput = z.infer<typeof scorecardInputSchema>;

/** Applications in SAVED or PLANNING have not been submitted, so employers cannot review them. */
export function isReviewableApplication(app: Pick<ApplicationRow, 'status'>): boolean {
  return app.status !== 'SAVED' && app.status !== 'PLANNING';
}

export interface CompanyApplication {
  app: ApplicationRow;
  job: JobRow;
}

/** Load an application only when the job belongs to the given company. */
export async function getCompanyApplication(applicationId: string, companyId: string): Promise<CompanyApplication | null> {
  const db = await getDb();
  const rows = await db
    .select({ app: applications, job: jobs })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .where(and(eq(applications.id, applicationId), eq(jobs.employerId, companyId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function getReviewableCompanyApplication(applicationId: string, companyId: string): Promise<CompanyApplication> {
  const row = await getCompanyApplication(applicationId, companyId);
  if (!row || !isReviewableApplication(row.app)) throw new ApiError(404, 'Application not found.');
  return row;
}

export async function setApplicationShortlisted(applicationId: string, companyId: string, shortlisted: boolean): Promise<ApplicationRow> {
  const row = await getReviewableCompanyApplication(applicationId, companyId);
  const db = await getDb();
  const updated = await db
    .update(applications)
    .set({ shortlisted, updatedAt: new Date() })
    .where(eq(applications.id, row.app.id))
    .returning();
  return updated[0]!;
}

export interface ScorecardJson {
  id: string;
  authorUserId: string;
  authorName: string;
  rating: number;
  recommendation: string;
  strengths: string;
  concerns: string;
  isMine: boolean;
  createdAt: string;
  updatedAt: string;
}

export function scorecardToJson(card: ScorecardRow, authorName: string, viewerId: string | null): ScorecardJson {
  return {
    id: card.id,
    authorUserId: card.authorUserId,
    authorName,
    rating: card.rating,
    recommendation: card.recommendation,
    strengths: card.strengths,
    concerns: card.concerns,
    isMine: card.authorUserId === viewerId,
    createdAt: card.createdAt.toISOString(),
    updatedAt: card.updatedAt.toISOString(),
  };
}

/** All team scorecards for one application, newest first, with author names. */
export async function listScorecardsForApplication(applicationId: string, viewerId: string | null): Promise<ScorecardJson[]> {
  const db = await getDb();
  const rows = await db
    .select({ card: applicationScorecards, name: users.name, email: users.email })
    .from(applicationScorecards)
    .innerJoin(users, eq(users.id, applicationScorecards.authorUserId))
    .where(eq(applicationScorecards.applicationId, applicationId))
    .orderBy(desc(applicationScorecards.updatedAt));
  return rows.map(({ card, name, email }) => scorecardToJson(card, name || email, viewerId));
}

/** Insert or update the signed-in member's scorecard for an application. */
export async function upsertScorecard(applicationId: string, authorUserId: string, input: ScorecardInput): Promise<ScorecardRow> {
  const db = await getDb();
  const now = new Date();
  const values = {
    rating: input.rating,
    recommendation: input.recommendation,
    strengths: input.strengths,
    concerns: input.concerns,
    updatedAt: now,
  };
  const rows = await db
    .insert(applicationScorecards)
    .values({ applicationId, authorUserId, ...values })
    .onConflictDoUpdate({
      target: [applicationScorecards.applicationId, applicationScorecards.authorUserId],
      set: values,
    })
    .returning();
  return rows[0]!;
}

export interface ScorecardSummary {
  count: number;
  averageRating: number | null;
  recommendations: string[];
}

/** Batch summary for applicant lists (one query, no N+1). */
export async function getScorecardSummaries(applicationIds: string[]): Promise<Map<string, ScorecardSummary>> {
  const out = new Map<string, ScorecardSummary>();
  const ids = Array.from(new Set(applicationIds.filter(Boolean)));
  if (ids.length === 0) return out;
  const db = await getDb();
  const rows = await db
    .select({ applicationId: applicationScorecards.applicationId, rating: applicationScorecards.rating, recommendation: applicationScorecards.recommendation })
    .from(applicationScorecards)
    .where(inArray(applicationScorecards.applicationId, ids));
  const sums = new Map<string, { count: number; ratingSum: number; recommendations: string[] }>();
  for (const row of rows) {
    const cur = sums.get(row.applicationId) ?? { count: 0, ratingSum: 0, recommendations: [] };
    cur.count += 1;
    cur.ratingSum += Number.isFinite(row.rating) ? row.rating : 0;
    cur.recommendations.push(row.recommendation);
    sums.set(row.applicationId, cur);
  }
  for (const [id, s] of sums) {
    out.set(id, {
      count: s.count,
      averageRating: s.count > 0 ? Math.round((s.ratingSum / s.count) * 10) / 10 : null,
      recommendations: s.recommendations,
    });
  }
  return out;
}
