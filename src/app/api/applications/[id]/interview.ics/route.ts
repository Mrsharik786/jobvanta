import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, companies, interviewSlots, jobs, users } from '@/db/schema';
import { ensureUuid, errorResponse, requireApiUser } from '@/lib/api';
import { getCompanyForUser } from '@/lib/employer';
import { ApiError } from '@/lib/errors';
import { buildInterviewIcs } from '@/lib/interview-slots';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  try {
    const user = await requireApiUser();
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'application id');
    const slotId = ensureUuid(new URL(req.url).searchParams.get('slotId') || '', 'interview time id');

    const db = await getDb();
    const rows = await db
      .select({ app: applications, job: jobs, company: companies, candidate: users })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .innerJoin(companies, eq(companies.id, jobs.employerId))
      .innerJoin(users, eq(users.id, applications.userId))
      .where(eq(applications.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(404, 'Application not found.');

    // Only the candidate who owns the application or an employer of the hiring company may download it.
    let allowed = row.app.userId === user.id;
    if (!allowed && user.role === 'EMPLOYER') {
      const company = await getCompanyForUser(user.id);
      allowed = Boolean(company && company.id === row.job.employerId);
    }
    if (!allowed) throw new ApiError(404, 'Application not found.');

    const slotRows = await db
      .select()
      .from(interviewSlots)
      .where(and(eq(interviewSlots.id, slotId), eq(interviewSlots.applicationId, id)))
      .limit(1);
    const slot = slotRows[0];
    if (!slot) throw new ApiError(404, 'Interview time not found.');
    if (slot.status === 'DECLINED' || slot.status === 'CANCELLED') {
      throw new ApiError(409, 'This interview time is no longer active.');
    }

    const ics = buildInterviewIcs({
      slot,
      jobTitle: row.job.title,
      companyName: row.company.name,
      candidateName: row.candidate.name,
    });
    return new NextResponse(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'attachment; filename="interview.ics"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
