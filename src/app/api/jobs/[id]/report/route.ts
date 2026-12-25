import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { jobReports, jobs } from '@/db/schema';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiUser, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { jobReportSchema } from '@/lib/schemas';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    await enforceRateLimit('job-report', user.id, 15, 3600);
    const { id: rawId } = await params;
    const jobId = ensureUuid(rawId, 'job id');
    const data = await parseJson(req, jobReportSchema);
    const db = await getDb();
    const jobRows = await db.select({ id: jobs.id }).from(jobs).where(eq(jobs.id, jobId)).limit(1);
    if (!jobRows[0]) throw new ApiError(404, 'Job not found.');
    const inserted = await db.insert(jobReports).values({ jobId, userId: user.id, reason: data.reason, details: data.details }).returning({ id: jobReports.id });
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'job.report', targetType: 'job', targetId: jobId, details: { reason: data.reason, reportId: inserted[0]?.id }, ip: getClientIp(req) });
    return jsonOk({ ok: true, reportId: inserted[0]?.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
