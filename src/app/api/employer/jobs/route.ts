import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, companies, jobs } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { invalidateSearchCache } from '@/lib/cache';
import { requireApiCompany } from '@/lib/employer';
import { employerJobFields, employerJobToJson } from '@/lib/employer-jobs';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { employerJobSchema } from '@/lib/schemas';

export async function GET() {
  try {
    const user = await requireApiRole(['EMPLOYER']);
    const company = await requireApiCompany(user);
    const db = await getDb();
    const rows = await db.select().from(jobs).where(eq(jobs.employerId, company.id)).orderBy(desc(jobs.createdAt));
    const counts = await db
      .select({ jobId: applications.jobId, count: sql<number>`count(*)::int` })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .where(eq(jobs.employerId, company.id))
      .groupBy(applications.jobId);
    const countMap = new Map(counts.map((c) => [c.jobId, c.count]));
    return jsonOk({ jobs: rows.map((r) => ({ ...employerJobToJson(r), applicationCount: countMap.get(r.id) ?? 0 })) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('employer-job-create', user.id, 60, 3600);
    const company = await requireApiCompany(user);
    const data = await parseJson(req, employerJobSchema);
    if (data.salaryMin != null && data.salaryMax != null && data.salaryMax < data.salaryMin) {
      throw new ApiError(400, 'Maximum salary must be greater than or equal to minimum salary.');
    }
    const id = crypto.randomUUID();
    const fields = employerJobFields(data, company, id);
    const db = await getDb();
    const duplicate = await db
      .select({ id: jobs.id })
      .from(jobs)
      .where(and(eq(jobs.employerId, company.id), eq(jobs.fingerprint, fields.fingerprint), inArray(jobs.status, ['ACTIVE', 'PENDING'])))
      .limit(1);
    if (duplicate[0]) throw new ApiError(409, 'You already have an active listing with this title and location. Edit that listing instead.');
    const now = new Date();
    const inserted = await db.insert(jobs).values({ ...fields, discoveredAt: now, createdAt: now, updatedAt: now }).returning();
    invalidateSearchCache();
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'employer.job_create', targetType: 'job', targetId: id, details: { title: fields.title }, ip: getClientIp(req) });
    return jsonOk({ job: employerJobToJson(inserted[0]!) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
