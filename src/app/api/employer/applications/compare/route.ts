import { NextRequest } from 'next/server';
import { and, eq, inArray, notInArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { applicationScorecards, applications, jobs, resumes, users } from '@/db/schema';
import { ensureUuid, errorResponse, jsonOk, requireApiRole } from '@/lib/api';
import { requireApiCompany } from '@/lib/employer';
import { ApiError } from '@/lib/errors';
import { canonicalSkill } from '@/lib/jobs/taxonomy';
import { normalizeProfile } from '@/lib/schemas';

const MAX_COMPARE = 4;

/**
 * Side-by-side candidate comparison for up to four applications to the
 * employer's own jobs. Includes profile facts, attached resume ATS score,
 * shortlist flag, and team scorecards.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await requireApiRole(['EMPLOYER']);
    const company = await requireApiCompany(user);
    const sp = new URL(req.url).searchParams;
    const rawIds = (sp.get('ids') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const ids = Array.from(new Set(rawIds.map((id) => ensureUuid(id, 'application id'))));
    if (ids.length < 2) throw new ApiError(400, 'Select at least 2 applicants to compare.');
    if (ids.length > MAX_COMPARE) throw new ApiError(400, `You can compare up to ${MAX_COMPARE} applicants at a time.`);

    const db = await getDb();
    const rows = await db
      .select({
        app: applications,
        job: jobs,
        candidate: users,
        resume: { id: resumes.id, name: resumes.name, atsScore: resumes.atsScore, source: resumes.source },
      })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .innerJoin(users, eq(users.id, applications.userId))
      .leftJoin(resumes, eq(resumes.id, applications.resumeId))
      .where(and(inArray(applications.id, ids), eq(jobs.employerId, company.id), notInArray(applications.status, ['SAVED', 'PLANNING'])));

    if (rows.length === 0) throw new ApiError(404, 'Applications not found.');

    // Fall back to each candidate's primary resume when the application has no resume attached.
    const missingResumeUserIds = Array.from(new Set(rows.filter((r) => !r.resume?.id).map((r) => r.candidate.id)));
    const fallbackResumes = new Map<string, { id: string; name: string; atsScore: number; source: string }>();
    if (missingResumeUserIds.length > 0) {
      const primary = await db
        .select({ userId: resumes.userId, id: resumes.id, name: resumes.name, atsScore: resumes.atsScore, source: resumes.source })
        .from(resumes)
        .where(and(inArray(resumes.userId, missingResumeUserIds), eq(resumes.isPrimary, true)));
      for (const r of primary) {
        fallbackResumes.set(r.userId, { id: r.id, name: r.name, atsScore: r.atsScore, source: r.source });
      }
    }

    const cardRows = await db
      .select({
        applicationId: applicationScorecards.applicationId,
        rating: applicationScorecards.rating,
        recommendation: applicationScorecards.recommendation,
        strengths: applicationScorecards.strengths,
        concerns: applicationScorecards.concerns,
        updatedAt: applicationScorecards.updatedAt,
        authorName: users.name,
        authorEmail: users.email,
      })
      .from(applicationScorecards)
      .innerJoin(users, eq(users.id, applicationScorecards.authorUserId))
      .where(inArray(applicationScorecards.applicationId, ids));
    const cardsByApp = new Map<string, Array<{ authorName: string; rating: number; recommendation: string; strengths: string; concerns: string; updatedAt: string }>>();
    for (const card of cardRows) {
      const list = cardsByApp.get(card.applicationId) ?? [];
      list.push({
        authorName: card.authorName || card.authorEmail,
        rating: card.rating,
        recommendation: card.recommendation,
        strengths: card.strengths,
        concerns: card.concerns,
        updatedAt: card.updatedAt.toISOString(),
      });
      cardsByApp.set(card.applicationId, list);
    }

    const rowById = new Map(rows.map((r) => [r.app.id, r]));
    const result = ids
      .map((id) => rowById.get(id))
      .filter((r): r is (typeof rows)[number] => Boolean(r))
      .map(({ app, job, candidate, resume }) => {
        const p = normalizeProfile(candidate.profile);
        const skills = Array.from(
          new Set([...p.skills, ...p.technicalSkills, ...p.professionalSkills, ...p.transferableSkills].map((s) => s.trim()).filter(Boolean)),
        );
        const requiredSkills = Array.from(new Set((job.skillsRequired ?? []).map((s) => canonicalSkill(s)).filter(Boolean)));
        const have = new Set(skills.map((s) => canonicalSkill(s).toLowerCase()));
        const matchedRequiredSkills = requiredSkills.filter((s) => have.has(s.toLowerCase()));
        const attachedResume = resume?.id ? resume : fallbackResumes.get(candidate.id) ?? null;
        const cards = cardsByApp.get(app.id) ?? [];
        const rated = cards.filter((c) => Number.isFinite(c.rating) && c.rating > 0);
        const averageRating = rated.length > 0 ? Math.round((rated.reduce((sum, c) => sum + c.rating, 0) / rated.length) * 10) / 10 : null;

        return {
          id: app.id,
          status: app.status,
          shortlisted: app.shortlisted,
          source: app.source,
          appliedAt: app.appliedAt ? app.appliedAt.toISOString() : null,
          createdAt: app.createdAt.toISOString(),
          hasCoverLetter: Boolean(app.coverLetter && app.coverLetter.trim()),
          job: {
            id: job.id,
            title: job.title,
            location: job.location,
            employmentType: job.employmentType,
            skillsRequired: requiredSkills,
            matchedRequiredSkills,
          },
          candidate: {
            id: candidate.id,
            name: candidate.name,
            headline: candidate.headline || p.careerPaths[0]?.title || '',
            location: candidate.location || p.location,
            yearsExperience: p.yearsExperience,
            highestEducation: p.highestEducation,
            skills: skills.slice(0, 40),
            summary: p.summary,
            certifications: p.certifications,
            languages: p.languages,
          },
          resume: attachedResume ? { id: attachedResume.id, name: attachedResume.name, atsScore: attachedResume.atsScore, source: attachedResume.source } : null,
          scorecards: cards,
          averageRating,
        };
      });

    return jsonOk({ applications: result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
