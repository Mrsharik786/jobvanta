import { NextRequest } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { jobReports, jobs, users } from '@/db/schema';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { invalidateSearchCache } from '@/lib/cache';
import { ApiError } from '@/lib/errors';
import { notifyJobClosed } from '@/lib/notifications';
import { reportResolveSchema } from '@/lib/schemas';

export async function GET() {
  try {
    await requireApiRole(['ADMIN']);
    const db = await getDb();
    const rows = await db
      .select({ report: jobReports, jobTitle: jobs.title, jobCompany: jobs.companyName, jobStatus: jobs.status, jobSource: jobs.sourceName, reporterName: users.name, reporterEmail: users.email })
      .from(jobReports)
      .innerJoin(jobs, eq(jobs.id, jobReports.jobId))
      .innerJoin(users, eq(users.id, jobReports.userId))
      .orderBy(desc(jobReports.createdAt))
      .limit(150);
    return jsonOk({ reports: rows.map((r) => ({ ...r.report, jobTitle: r.jobTitle, jobCompany: r.jobCompany, jobStatus: r.jobStatus, jobSource: r.jobSource, reporterName: r.reporterName, reporterEmail: r.reporterEmail })) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const actor = await requireApiRole(['ADMIN']);
    const id = ensureUuid(new URL(req.url).searchParams.get('id') || '', 'report id');
    const data = await parseJson(req, reportResolveSchema);
    const db = await getDb();
    const rows = await db.select().from(jobReports).where(eq(jobReports.id, id)).limit(1);
    const report = rows[0];
    if (!report) throw new ApiError(404, 'Report not found.');
    const now = new Date();
    const updated = await db
      .update(jobReports)
      .set({ status: data.status, adminNote: data.adminNote, resolvedAt: now })
      .where(eq(jobReports.id, id))
      .returning();
    if (data.removeJob) {
      const jobRows = await db.select().from(jobs).where(eq(jobs.id, report.jobId)).limit(1);
      const job = jobRows[0];
      if (job) {
        await db.update(jobs).set({ status: 'REMOVED', isActive: false, updatedAt: now, lastCheckedAt: now }).where(eq(jobs.id, job.id));
        if (job.status === 'ACTIVE') await notifyJobClosed(job);
        invalidateSearchCache();
      }
    }
    await logAudit({ actorId: actor.id, actorEmail: actor.email, action: 'admin.report_resolve', targetType: 'job_report', targetId: id, details: { status: data.status, removeJob: data.removeJob, jobId: report.jobId }, ip: getClientIp(req) });
    return jsonOk({ report: updated[0] });
  } catch (error) {
    return errorResponse(error);
  }
}
