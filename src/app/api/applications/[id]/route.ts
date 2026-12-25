import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, savedJobs } from '@/db/schema';
import { ensureUuid, errorResponse, jsonOk, parseJson, requireApiUser, verifySameOrigin } from '@/lib/api';
import { ApiError } from '@/lib/errors';
import { applicationUpdateSchema } from '@/lib/schemas';

type Ctx = { params: Promise<{ id: string }> };

function parseOptionalDateStrict(value: string | null | undefined, label: string): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new ApiError(400, `Invalid ${label}.`);
  return d;
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'application id');
    const data = await parseJson(req, applicationUpdateSchema);
    const db = await getDb();
    const rows = await db.select().from(applications).where(and(eq(applications.id, id), eq(applications.userId, user.id))).limit(1);
    const existing = rows[0];
    if (!existing) throw new ApiError(404, 'Application not found.');

    const updates: Partial<typeof applications.$inferInsert> = { updatedAt: new Date() };
    if (data.status !== undefined) {
      updates.status = data.status;
      if (data.status === 'APPLIED' && !existing.appliedAt) updates.appliedAt = new Date();
      if (data.status === 'INTERVIEW_SCHEDULED' && existing.status !== 'INTERVIEW_SCHEDULED') updates.interviewReminderSent = false;
    }
    if (data.notes !== undefined) updates.notes = data.notes;
    if (data.recruiterName !== undefined) updates.recruiterName = data.recruiterName;
    if (data.recruiterEmail !== undefined) updates.recruiterEmail = data.recruiterEmail;
    if (data.coverLetter !== undefined) updates.coverLetter = data.coverLetter;
    if (data.tailoredResume !== undefined) updates.tailoredResume = data.tailoredResume;
    if (data.resumeId !== undefined) updates.resumeId = data.resumeId;
    const interviewAt = parseOptionalDateStrict(data.interviewAt, 'interview date');
    if (interviewAt !== undefined) {
      updates.interviewAt = interviewAt;
      if (interviewAt && existing.interviewAt?.getTime() !== interviewAt.getTime()) updates.interviewReminderSent = false;
    }
    const reminderAt = parseOptionalDateStrict(data.reminderAt, 'reminder date');
    if (reminderAt !== undefined) {
      updates.reminderAt = reminderAt;
      if (!reminderAt || existing.reminderAt?.getTime() !== reminderAt.getTime()) updates.reminderSent = false;
    }

    const updated = await db.update(applications).set(updates).where(eq(applications.id, id)).returning();
    return jsonOk({ application: updated[0] });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'application id');
    const db = await getDb();
    const rows = await db.select().from(applications).where(and(eq(applications.id, id), eq(applications.userId, user.id))).limit(1);
    const existing = rows[0];
    if (!existing) throw new ApiError(404, 'Application not found.');
    await db.delete(applications).where(eq(applications.id, id));
    if (existing.jobId) {
      await db.delete(savedJobs).where(and(eq(savedJobs.userId, user.id), eq(savedJobs.jobId, existing.jobId)));
    }
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
