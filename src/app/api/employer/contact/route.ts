import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, companies, jobs, outreachMessages, users } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { requireApiCompany } from '@/lib/employer';
import { createNotification } from '@/lib/notifications';
import { enforceRateLimit } from '@/lib/rate-limit';
import { normalizeProfile } from '@/lib/schemas';
import { contactEmployerSchema } from '@/lib/schemas';

/** Candidate sends a message to the employer about one of their applications. */
export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['USER', 'ADMIN']);
    await enforceRateLimit('contact-employer', user.id, 30, 3600);
    const data = await parseJson(req, contactEmployerSchema);
    const db = await getDb();
    const rows = await db
      .select({ app: applications, job: jobs, company: companies })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .innerJoin(companies, eq(companies.id, jobs.employerId))
      .where(and(eq(applications.id, data.applicationId), eq(applications.userId, user.id)))
      .limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(404, 'Application not found or this job is not hosted by an employer on JOBVANTA.');
    await db.insert(outreachMessages).values({
      companyId: row.company.id,
      employerUserId: row.company.userId,
      candidateUserId: user.id,
      applicationId: row.app.id,
      subject: data.subject,
      body: data.body,
    });
    await createNotification({
      userId: row.company.userId,
      type: 'MESSAGE',
      title: `Message from ${user.name}: ${data.subject}`,
      body: data.body.slice(0, 500),
      link: '/employer/applications',
      dedupeKey: `employer-message:${row.app.id}:${Date.now()}`,
    });
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'message.employer', targetType: 'application', targetId: row.app.id, ip: getClientIp(req) });
    return jsonOk({ ok: true }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
