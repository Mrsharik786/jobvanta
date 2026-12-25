import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, companies, jobs, outreachMessages, users } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { requireApiCompany } from '@/lib/employer';
import { ApiError } from '@/lib/errors';
import { createNotification } from '@/lib/notifications';
import { enforceRateLimit } from '@/lib/rate-limit';
import { contactCandidateSchema, normalizeProfile } from '@/lib/schemas';

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('employer-contact', user.id, 120, 3600);
    const company = await requireApiCompany(user);
    const data = await parseJson(req, contactCandidateSchema);
    const db = await getDb();
    const candidateRows = await db.select().from(users).where(eq(users.id, data.candidateUserId)).limit(1);
    const candidate = candidateRows[0];
    if (!candidate || candidate.role !== 'USER' || candidate.suspended) throw new ApiError(404, 'Candidate not found.');

    let applicationId: string | null = null;
    if (data.applicationId) {
      const appRows = await db
        .select({ id: applications.id })
        .from(applications)
        .innerJoin(jobs, eq(jobs.id, applications.jobId))
        .where(and(eq(applications.id, data.applicationId), eq(applications.userId, candidate.id), eq(jobs.employerId, company.id)))
        .limit(1);
      if (!appRows[0]) throw new ApiError(403, 'You can only message this candidate about an application to your company.');
      applicationId = appRows[0].id;
    } else {
      // General outreach requires the candidate's explicit search consent.
      const profile = normalizeProfile(candidate.profile);
      if (!profile.searchable || !profile.openToWork) {
        throw new ApiError(403, 'This candidate has not opted in to employer messages.', 'NO_CONSENT');
      }
    }

    const inserted = await db
      .insert(outreachMessages)
      .values({ companyId: company.id, employerUserId: user.id, candidateUserId: candidate.id, applicationId, subject: data.subject, body: data.body })
      .returning({ id: outreachMessages.id });

    await createNotification({
      userId: candidate.id,
      type: 'MESSAGE',
      title: `Message from ${company.name}`,
      body: `${data.subject} — ${data.body.slice(0, 400)}`,
      link: applicationId ? `/applications?open=${applicationId}` : '/applications',
      dedupeKey: `employer-outreach:${inserted[0]?.id}`,
    });
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'employer.contact_candidate', targetType: 'user', targetId: candidate.id, details: { applicationId, companyId: company.id }, ip: getClientIp(req) });
    return jsonOk({ ok: true, messageId: inserted[0]?.id }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export { companies };
