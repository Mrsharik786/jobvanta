import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { jobs } from '@/db/schema';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { invalidateSearchCache } from '@/lib/cache';
import { ApiError } from '@/lib/errors';
import { notifyJobClosed } from '@/lib/notifications';
import { adminJobUpdateSchema } from '@/lib/schemas';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    verifySameOrigin(req);
    const actor = await requireApiRole(['ADMIN']);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'job id');
    const data = await parseJson(req, adminJobUpdateSchema);
    if (!data.status) throw new ApiError(400, 'Choose a listing status.');
    const db = await getDb();
    const rows = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
    const previous = rows[0];
    if (!previous) throw new ApiError(404, 'Job not found.');
    const now = new Date();
    const active = data.status === 'ACTIVE';
    const updated = await db
      .update(jobs)
      .set({ status: data.status, isActive: active, lastCheckedAt: now, updatedAt: now })
      .where(eq(jobs.id, id))
      .returning();
    if (previous.status === 'ACTIVE' && !active) await notifyJobClosed(previous);
    invalidateSearchCache();
    await logAudit({ actorId: actor.id, actorEmail: actor.email, action: 'admin.job_status', targetType: 'job', targetId: id, details: { from: previous.status, to: data.status, title: previous.title }, ip: getClientIp(req) });
    return jsonOk({ job: { id: updated[0]!.id, status: updated[0]!.status } });
  } catch (error) {
    return errorResponse(error);
  }
}
