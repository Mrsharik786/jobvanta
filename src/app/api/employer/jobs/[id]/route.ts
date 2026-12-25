import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { jobs } from '@/db/schema';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { invalidateSearchCache } from '@/lib/cache';
import { requireApiCompany } from '@/lib/employer';
import { employerJobFields, employerJobToJson } from '@/lib/employer-jobs';
import { ApiError } from '@/lib/errors';
import { notifyJobClosed, notifySavedJobUpdated } from '@/lib/notifications';
import { enforceRateLimit } from '@/lib/rate-limit';
import { employerJobSchema } from '@/lib/schemas';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const user = await requireApiRole(['EMPLOYER']);
    const company = await requireApiCompany(user);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'job id');
    const db = await getDb();
    const rows = await db.select().from(jobs).where(and(eq(jobs.id, id), eq(jobs.employerId, company.id))).limit(1);
    if (!rows[0]) throw new ApiError(404, 'Job not found.');
    return jsonOk({ job: employerJobToJson(rows[0]) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('employer-job-update', user.id, 180, 3600);
    const company = await requireApiCompany(user);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'job id');
    const data = await parseJson(req, employerJobSchema);
    if (data.salaryMin != null && data.salaryMax != null && data.salaryMax < data.salaryMin) {
      throw new ApiError(400, 'Maximum salary must be greater than or equal to minimum salary.');
    }
    const db = await getDb();
    const rows = await db.select().from(jobs).where(and(eq(jobs.id, id), eq(jobs.employerId, company.id))).limit(1);
    const previous = rows[0];
    if (!previous) throw new ApiError(404, 'Job not found.');
    if (previous.status === 'REMOVED') throw new ApiError(409, 'A removed listing cannot be edited. Create a new listing instead.');
    const fields = employerJobFields(data, company, previous.id);
    const now = new Date();
    const updated = await db
      .update(jobs)
      .set({ ...fields, postedAt: previous.postedAt ?? fields.postedAt, status: 'ACTIVE', isActive: true, updatedAt: now, lastCheckedAt: now })
      .where(eq(jobs.id, previous.id))
      .returning();
    const row = updated[0]!;
    const changes: string[] = [];
    if (previous.title !== row.title) changes.push('title');
    if (previous.location !== row.location) changes.push('location');
    if ((previous.salaryMin ?? null) !== (row.salaryMin ?? null) || (previous.salaryMax ?? null) !== (row.salaryMax ?? null)) changes.push('pay range');
    if (previous.workplaceType !== row.workplaceType) changes.push('work arrangement');
    if (previous.status !== 'ACTIVE') changes.push('listing reopened');
    await notifySavedJobUpdated(row, changes);
    invalidateSearchCache();
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'employer.job_update', targetType: 'job', targetId: row.id, details: { changes }, ip: getClientIp(req) });
    return jsonOk({ job: employerJobToJson(row) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    const company = await requireApiCompany(user);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'job id');
    const db = await getDb();
    const rows = await db.select().from(jobs).where(and(eq(jobs.id, id), eq(jobs.employerId, company.id))).limit(1);
    const previous = rows[0];
    if (!previous) throw new ApiError(404, 'Job not found.');
    const now = new Date();
    const wasActive = previous.status === 'ACTIVE';
    await db.update(jobs).set({ status: 'REMOVED', isActive: false, updatedAt: now, lastCheckedAt: now }).where(eq(jobs.id, id));
    if (wasActive) await notifyJobClosed(previous);
    invalidateSearchCache();
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'employer.job_remove', targetType: 'job', targetId: id, details: { title: previous.title }, ip: getClientIp(req) });
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
