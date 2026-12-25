import { NextRequest } from 'next/server';
import { and, desc, eq, inArray, notInArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, jobs, resumes, users } from '@/db/schema';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { requireApiCompany } from '@/lib/employer';
import { getScorecardSummaries } from '@/lib/scorecards';
import { ApiError } from '@/lib/errors';
import { createNotification } from '@/lib/notifications';
import { enforceRateLimit } from '@/lib/rate-limit';
import { employerApplicationUpdateSchema, normalizeProfile } from '@/lib/schemas';
import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from '@/lib/types';

function candidateSummary(row: typeof users.$inferSelect) {
  const p = normalizeProfile(row.profile);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    headline: row.headline,
    location: row.location || p.location,
    yearsExperience: p.yearsExperience,
    highestEducation: p.highestEducation,
    skills: p.skills,
    technicalSkills: p.technicalSkills,
    professionalSkills: p.professionalSkills,
    transferableSkills: p.transferableSkills,
    certifications: p.certifications,
    languages: p.languages,
    summary: p.summary,
    careerPaths: p.careerPaths,
    experience: p.experience,
    education: p.education,
  };
}

export async function GET() {
  try {
    const user = await requireApiRole(['EMPLOYER']);
    const company = await requireApiCompany(user);
    const db = await getDb();
    const rows = await db
      .select({
        app: applications,
        job: { id: jobs.id, title: jobs.title, location: jobs.location, employmentType: jobs.employmentType, status: jobs.status },
        candidate: users,
        resume: { id: resumes.id, name: resumes.name, parsedData: resumes.parsedData, atsScore: resumes.atsScore, source: resumes.source, hasFile: resumes.storageKey },
      })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .innerJoin(users, eq(users.id, applications.userId))
      .leftJoin(resumes, eq(resumes.id, applications.resumeId))
      .where(and(eq(jobs.employerId, company.id), notInArray(applications.status, ['SAVED', 'PLANNING'])))
      .orderBy(desc(applications.updatedAt))
      .limit(300);

    const missingResumeUserIds = Array.from(new Set(rows.filter((r) => !r.resume?.id).map((r) => r.candidate.id)));
    const fallbackResumes = new Map<string, { id: string; name: string; parsedData: typeof resumes.$inferSelect.parsedData; atsScore: number; source: string; hasFile: string | null }>();
    if (missingResumeUserIds.length > 0) {
      const primary = await db
        .select({ userId: resumes.userId, id: resumes.id, name: resumes.name, parsedData: resumes.parsedData, atsScore: resumes.atsScore, source: resumes.source, hasFile: resumes.storageKey })
        .from(resumes)
        .where(and(inArray(resumes.userId, missingResumeUserIds), eq(resumes.isPrimary, true)));
      for (const r of primary) fallbackResumes.set(r.userId, r);
    }

    const scorecardSummaries = await getScorecardSummaries(rows.map((r) => r.app.id));

    return jsonOk(
      {
        applications: rows.map(({ app, job, candidate, resume }) => {
          const attached = resume?.id
            ? resume
            : fallbackResumes.get(candidate.id) ?? null;
          const scorecards = scorecardSummaries.get(app.id) ?? { count: 0, averageRating: null, recommendations: [] };
          return {
            id: app.id,
            status: app.status,
            shortlisted: app.shortlisted,
            source: app.source,
            coverLetter: app.coverLetter,
            employerNotes: app.employerNotes,
            scorecards,
            appliedAt: app.appliedAt,
            interviewAt: app.interviewAt,
            recruiterName: app.recruiterName,
            recruiterEmail: app.recruiterEmail,
            createdAt: app.createdAt,
            updatedAt: app.updatedAt,
            job,
            candidate: candidateSummary(candidate),
            resume: attached ? { id: attached.id, name: attached.name, parsedData: attached.parsedData, atsScore: attached.atsScore, source: attached.source, hasFile: Boolean(attached.hasFile) } : null,
          };
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('employer-application-update', user.id, 600, 3600);
    const company = await requireApiCompany(user);
    const url = new URL(req.url);
    const id = ensureUuid(url.searchParams.get('id') || '', 'application id');
    const data = await parseJson(req, employerApplicationUpdateSchema);
    const db = await getDb();
    const rows = await db
      .select({ app: applications, job: jobs })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .where(and(eq(applications.id, id), eq(jobs.employerId, company.id)))
      .limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(404, 'Application not found.');
    const updates: Partial<typeof applications.$inferInsert> = { updatedAt: new Date() };
    if (data.notes !== undefined) updates.employerNotes = data.notes;
    if (data.status !== undefined) updates.status = data.status;
    const updated = await db.update(applications).set(updates).where(eq(applications.id, id)).returning();
    if (data.status !== undefined && data.status !== row.app.status) {
      const label = APPLICATION_STATUS_LABELS[data.status as ApplicationStatus] ?? data.status;
      await createNotification({
        userId: row.app.userId,
        type: 'MESSAGE',
        title: `Application update: ${row.job.title}`,
        body: `${company.name} moved your application to “${label}”.`,
        link: `/applications?open=${row.app.id}`,
        dedupeKey: `application-status:${row.app.id}:${data.status}:${Date.now()}`,
      });
    }
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'employer.application_update', targetType: 'application', targetId: id, details: { status: data.status, notesChanged: data.notes !== undefined }, ip: getClientIp(req) });
    return jsonOk({ application: updated[0] });
  } catch (error) {
    return errorResponse(error);
  }
}
