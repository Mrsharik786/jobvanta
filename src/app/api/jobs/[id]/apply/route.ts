import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, companies, jobs, resumes, savedJobs } from '@/db/schema';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiUser, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { notifyEmployerNewApplication } from '@/lib/notifications';
import { enforceRateLimit } from '@/lib/rate-limit';
import { jobApplySchema } from '@/lib/schemas';

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    await enforceRateLimit('job-apply', user.id, 60, 3600);
    const { id: rawId } = await params;
    const jobId = ensureUuid(rawId, 'job id');
    const data = await parseJson(req, jobApplySchema);
    const db = await getDb();
    const jobRows = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
    const job = jobRows[0];
    if (!job || job.status === 'REMOVED') throw new ApiError(404, 'Job not found.');
    if (job.status !== 'ACTIVE') throw new ApiError(400, 'This listing is closed and no longer accepts applications.');

    if (data.resumeId) {
      const owned = await db.select({ id: resumes.id }).from(resumes).where(and(eq(resumes.id, data.resumeId), eq(resumes.userId, user.id))).limit(1);
      if (!owned[0]) throw new ApiError(400, 'Choose one of your own resumes.');
    }

    const mode = data.mode ?? (job.employerId ? 'INTERNAL' : 'EXTERNAL');
    if (mode === 'INTERNAL' && !job.employerId) {
      throw new ApiError(400, 'This listing is hosted on an external site. Use the original application link.');
    }

    const existingRows = await db.select().from(applications).where(and(eq(applications.userId, user.id), eq(applications.jobId, jobId))).limit(1);
    const existing = existingRows[0];
    const now = new Date();
    let application = existing;
    let alreadyApplied = false;

    if (mode === 'EXTERNAL') {
      // JOBVANTA does not submit anything to the external site. This records that the user reported applying.
      if (existing && existing.status !== 'SAVED' && existing.status !== 'PLANNING') {
        alreadyApplied = true;
      } else if (existing) {
        const updated = await db
          .update(applications)
          .set({ status: 'APPLIED', appliedAt: existing.appliedAt ?? now, source: 'EXTERNAL', coverLetter: data.coverLetter || existing.coverLetter, resumeId: data.resumeId ?? existing.resumeId, updatedAt: now })
          .where(eq(applications.id, existing.id))
          .returning();
        application = updated[0]!;
      } else {
        const inserted = await db
          .insert(applications)
          .values({ userId: user.id, jobId, status: 'APPLIED', appliedAt: now, source: 'EXTERNAL', coverLetter: data.coverLetter, resumeId: data.resumeId ?? null })
          .returning();
        application = inserted[0]!;
      }
      await db.insert(savedJobs).values({ userId: user.id, jobId }).onConflictDoNothing();
      await logAudit({ actorId: user.id, actorEmail: user.email, action: 'job.apply_external_recorded', targetType: 'job', targetId: jobId, details: { applicationId: application?.id }, ip: getClientIp(req) });
      return jsonOk({ application, external: true, alreadyApplied, applicationUrl: job.applicationUrl });
    }

    // Internal employer-hosted job on JOBVANTA.
    if (existing && !['SAVED', 'PLANNING'].includes(existing.status)) {
      alreadyApplied = true;
      return jsonOk({ application: existing, external: false, alreadyApplied });
    }
    if (existing) {
      const updated = await db
        .update(applications)
        .set({ status: 'APPLIED', appliedAt: now, source: 'JOBVANTA', coverLetter: data.coverLetter ?? existing.coverLetter, resumeId: data.resumeId ?? existing.resumeId, updatedAt: now })
        .where(eq(applications.id, existing.id))
        .returning();
      application = updated[0]!;
    } else {
      const inserted = await db
        .insert(applications)
        .values({ userId: user.id, jobId, status: 'APPLIED', appliedAt: now, source: 'JOBVANTA', coverLetter: data.coverLetter, resumeId: data.resumeId ?? null })
        .returning();
      application = inserted[0]!;
    }
    await db.insert(savedJobs).values({ userId: user.id, jobId }).onConflictDoNothing();

    if (job.employerId) {
      const companyRows = await db.select().from(companies).where(eq(companies.id, job.employerId)).limit(1);
      if (companyRows[0]) {
        await notifyEmployerNewApplication({
          employerUserId: companyRows[0].userId,
          jobId,
          jobTitle: job.title,
          candidateName: user.name,
          applicationId: application!.id,
        });
      }
    }
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'job.apply_internal', targetType: 'job', targetId: jobId, details: { applicationId: application?.id }, ip: getClientIp(req) });
    return jsonOk({ application, external: false, alreadyApplied, applicationUrl: `/applications?open=${application!.id}` });
  } catch (error) {
    return errorResponse(error);
  }
}
