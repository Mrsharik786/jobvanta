import { NextRequest } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, jobs, savedJobs } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, parseJson, requireApiUser, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { applicationCreateSchema } from '@/lib/schemas';

export async function GET() {
  try {
    const user = await requireApiUser();
    const db = await getDb();
    const rows = await db
      .select({
        app: applications,
        job: {
          id: jobs.id,
          title: jobs.title,
          companyName: jobs.companyName,
          location: jobs.location,
          workplaceType: jobs.workplaceType,
          employmentType: jobs.employmentType,
          isRemote: jobs.isRemote,
          source: jobs.source,
          sourceName: jobs.sourceName,
          sourceUrl: jobs.sourceUrl,
          applicationUrl: jobs.applicationUrl,
          status: jobs.status,
          salaryMin: jobs.salaryMin,
          salaryMax: jobs.salaryMax,
          salaryCurrency: jobs.salaryCurrency,
          salaryPeriod: jobs.salaryPeriod,
          salaryRaw: jobs.salaryRaw,
          companyLogo: jobs.companyLogo,
          employerId: jobs.employerId,
        },
      })
      .from(applications)
      .leftJoin(jobs, eq(jobs.id, applications.jobId))
      .where(eq(applications.userId, user.id))
      .orderBy(desc(applications.updatedAt));
    return jsonOk(
      {
        applications: rows.map(({ app, job }) => ({
          ...app,
          job: job?.id ? job : null,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    await enforceRateLimit('application-create', user.id, 120, 3600);
    const data = await parseJson(req, applicationCreateSchema);
    const db = await getDb();
    const jobRows = await db.select().from(jobs).where(eq(jobs.id, data.jobId)).limit(1);
    const job = jobRows[0];
    if (!job || job.status === 'REMOVED') throw new ApiError(404, 'Job not found.');
    const existing = await db.select().from(applications).where(and(eq(applications.userId, user.id), eq(applications.jobId, data.jobId))).limit(1);
    let app = existing[0];
    if (!app) {
      const inserted = await db
        .insert(applications)
        .values({ userId: user.id, jobId: data.jobId, status: data.status, source: job.source === 'employer' ? 'JOBVANTA' : 'EXTERNAL' })
        .returning();
      app = inserted[0]!;
    }
    await db.insert(savedJobs).values({ userId: user.id, jobId: data.jobId }).onConflictDoNothing();
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'application.create', targetType: 'application', targetId: app.id, ip: getClientIp(req) });
    return jsonOk({ application: app }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
