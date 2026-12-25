import { NextRequest } from 'next/server';
import { and, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import { jobReports, jobs } from '@/db/schema';
import { errorResponse, jsonOk, requireApiRole, verifySameOrigin } from '@/lib/api';

export async function GET(req: NextRequest) {
  try {
    await requireApiRole(['ADMIN']);
    verifySameOrigin(req);
    const sp = new URL(req.url).searchParams;
    const q = (sp.get('q') || '').trim().slice(0, 100);
    const status = (sp.get('status') || '').trim().toUpperCase();
    const source = (sp.get('source') || '').trim();
    const db = await getDb();
    const conds: SQL[] = [];
    if (q) {
      const like = `%${q}%`;
      conds.push(or(ilike(jobs.title, like), ilike(jobs.companyName, like), ilike(jobs.location, like), ilike(jobs.sourceName, like))!);
    }
    if (['ACTIVE', 'PENDING', 'REMOVED', 'CLOSED'].includes(status)) conds.push(eq(jobs.status, status));
    if (source) conds.push(eq(jobs.source, source));
    const base = db.select().from(jobs);
    const rows = await (conds.length ? base.where(and(...conds)) : base).orderBy(desc(jobs.discoveredAt)).limit(80);
    const ids = rows.map((r) => r.id);
    const reportCounts = ids.length
      ? await db.select({ jobId: jobReports.jobId, count: sql<number>`count(*)::int` }).from(jobReports).where(and(inArray(jobReports.jobId, ids), eq(jobReports.status, 'OPEN'))).groupBy(jobReports.jobId)
      : [];
    const reportMap = new Map(reportCounts.map((r) => [r.jobId, r.count]));
    return jsonOk(
      {
        jobs: rows.map((r) => ({
          id: r.id, title: r.title, companyName: r.companyName, location: r.location, source: r.source, sourceName: r.sourceName,
          sourceUrl: r.sourceUrl, applicationUrl: r.applicationUrl, status: r.status, employerId: r.employerId, workplaceType: r.workplaceType,
          employmentType: r.employmentType, salaryMin: r.salaryMin, salaryMax: r.salaryMax, salaryCurrency: r.salaryCurrency, salaryPeriod: r.salaryPeriod,
          postedAt: r.postedAt?.toISOString() ?? null, discoveredAt: r.discoveredAt.toISOString(), openReports: reportMap.get(r.id) ?? 0,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
