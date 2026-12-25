import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, jobs, savedJobs } from '@/db/schema';
import { ensureUuid, errorResponse, jsonOk, requireApiUser, verifySameOrigin } from '@/lib/api';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    await enforceRateLimit('job-save', user.id, 180, 3600);
    const { id: rawId } = await params;
    const jobId = ensureUuid(rawId, 'job id');
    const db = await getDb();
    const jobRows = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
    const job = jobRows[0];
    if (!job || job.status === 'REMOVED') throw new ApiError(404, 'Job not found.');
    if (job.status !== 'ACTIVE') throw new ApiError(400, 'This listing is closed and can no longer be saved.');

    await db.insert(savedJobs).values({ userId: user.id, jobId }).onConflictDoNothing();
    const existing = await db.select().from(applications).where(and(eq(applications.userId, user.id), eq(applications.jobId, jobId))).limit(1);
    let applicationId = existing[0]?.id ?? null;
    if (!existing[0]) {
      const inserted = await db
        .insert(applications)
        .values({ userId: user.id, jobId, status: 'SAVED', source: job.source === 'employer' ? 'JOBVANTA' : 'EXTERNAL' })
        .onConflictDoNothing()
        .returning({ id: applications.id });
      applicationId = inserted[0]?.id ?? null;
    }
    return jsonOk({ saved: true, applicationId, status: existing[0]?.status ?? 'SAVED' });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    const { id: rawId } = await params;
    const jobId = ensureUuid(rawId, 'job id');
    const db = await getDb();
    await db.delete(savedJobs).where(and(eq(savedJobs.userId, user.id), eq(savedJobs.jobId, jobId)));
    const existing = await db.select().from(applications).where(and(eq(applications.userId, user.id), eq(applications.jobId, jobId))).limit(1);
    if (existing[0] && existing[0].status === 'SAVED') {
      await db.delete(applications).where(eq(applications.id, existing[0].id));
    }
    return jsonOk({ saved: false, applicationId: existing[0] && existing[0].status !== 'SAVED' ? existing[0].id : null, status: existing[0] && existing[0].status !== 'SAVED' ? existing[0].status : null });
  } catch (error) {
    return errorResponse(error);
  }
}
