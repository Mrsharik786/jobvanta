import { and, asc, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { applications, companies, interviewSlots, jobs, users, type CompanyRow, type JobRow, type UserRow } from '@/db/schema';
import { ApiError } from './errors';
import { createNotification } from './notifications';

export const INTERVIEW_SLOT_MODES = ['VIDEO', 'PHONE', 'ONSITE', 'OTHER'] as const;
export type InterviewSlotMode = (typeof INTERVIEW_SLOT_MODES)[number];

export const INTERVIEW_SLOT_MODE_LABELS: Record<string, string> = {
  VIDEO: 'Video call',
  PHONE: 'Phone call',
  ONSITE: 'On-site',
  OTHER: 'Other',
};

export const INTERVIEW_SLOT_STATUS_LABELS: Record<string, string> = {
  PROPOSED: 'Proposed',
  CONFIRMED: 'Confirmed',
  DECLINED: 'Declined',
  CANCELLED: 'Withdrawn',
};

export const createInterviewSlotSchema = z.object({
  startAt: z.string().trim().min(10, 'Choose a date and time.').max(64),
  durationMinutes: z.coerce.number().int().min(15, 'Use at least 15 minutes.').max(240, 'Use 240 minutes or less.').default(45),
  mode: z.enum(INTERVIEW_SLOT_MODES).default('VIDEO'),
  location: z.string().trim().max(500, 'Keep the location or link under 500 characters.').optional().default(''),
  note: z.string().trim().max(1000, 'Keep the note under 1000 characters.').optional().default(''),
});

export const candidateSlotActionSchema = z.object({ action: z.enum(['ACCEPT', 'DECLINE']) });
export const employerSlotActionSchema = z.object({ action: z.enum(['CANCEL']) });

export type ApplicationRow = typeof applications.$inferSelect;
export type InterviewSlotRow = typeof interviewSlots.$inferSelect;

export interface JsonInterviewSlot {
  id: string;
  applicationId: string;
  startAt: string;
  durationMinutes: number;
  mode: string;
  location: string;
  note: string;
  status: string;
  respondedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function slotToJson(row: InterviewSlotRow): JsonInterviewSlot {
  return {
    id: row.id,
    applicationId: row.applicationId,
    startAt: row.startAt.toISOString(),
    durationMinutes: row.durationMinutes,
    mode: row.mode,
    location: row.location,
    note: row.note,
    status: row.status,
    respondedAt: row.respondedAt ? row.respondedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function formatUtc(date: Date): string {
  const text = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
  return `${text} UTC`;
}

function slotWhenText(slot: Pick<InterviewSlotRow, 'startAt' | 'durationMinutes' | 'mode' | 'location'>): string {
  const mode = INTERVIEW_SLOT_MODE_LABELS[slot.mode] ?? slot.mode;
  const place = slot.location ? ` · ${slot.location}` : '';
  return `${formatUtc(slot.startAt)} (${slot.durationMinutes} min, ${mode}${place})`;
}

/** Load an application that belongs to one of the company's listings. */
export async function getCompanyApplication(applicationId: string, company: CompanyRow): Promise<{ app: ApplicationRow; job: JobRow; candidate: UserRow } | null> {
  const db = await getDb();
  const rows = await db
    .select({ app: applications, job: jobs, candidate: users })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .innerJoin(users, eq(users.id, applications.userId))
    .where(and(eq(applications.id, applicationId), eq(jobs.employerId, company.id)))
    .limit(1);
  return rows[0] ?? null;
}

/** Load an application owned by the signed-in candidate, with its employer company. */
export async function getCandidateApplication(applicationId: string, userId: string): Promise<{ app: ApplicationRow; job: JobRow; company: CompanyRow } | null> {
  const db = await getDb();
  const rows = await db
    .select({ app: applications, job: jobs, company: companies })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .innerJoin(companies, eq(companies.id, jobs.employerId))
    .where(and(eq(applications.id, applicationId), eq(applications.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function listSlots(applicationId: string): Promise<InterviewSlotRow[]> {
  const db = await getDb();
  return db.select().from(interviewSlots).where(eq(interviewSlots.applicationId, applicationId)).orderBy(asc(interviewSlots.startAt), asc(interviewSlots.createdAt));
}

export function parseSlotStart(value: string): Date {
  const start = new Date(value);
  if (Number.isNaN(start.getTime())) throw new ApiError(400, 'Enter a valid date and time.');
  return start;
}

type SlotCandidate = Pick<UserRow, 'id' | 'name'>;

export async function createInterviewSlot(input: {
  app: ApplicationRow;
  job: JobRow;
  candidate: SlotCandidate;
  company: CompanyRow;
  employerUserId: string;
  data: z.infer<typeof createInterviewSlotSchema>;
}): Promise<InterviewSlotRow> {
  const { app, job, candidate, company, employerUserId, data } = input;
  if (app.status === 'SAVED' || app.status === 'PLANNING') {
    throw new ApiError(409, 'This application has not been submitted yet. Interview times can be proposed after the candidate applies.');
  }
  const startAt = parseSlotStart(data.startAt);
  if (startAt.getTime() <= Date.now() + 60_000) {
    throw new ApiError(400, 'Choose a time at least a minute in the future.');
  }
  const db = await getDb();
  const open = await db
    .select({ id: interviewSlots.id })
    .from(interviewSlots)
    .where(and(eq(interviewSlots.applicationId, app.id), eq(interviewSlots.status, 'PROPOSED')));
  if (open.length >= 6) {
    throw new ApiError(409, 'There are already 6 open interview times for this candidate. Withdraw one before proposing another.');
  }
  const now = new Date();
  const inserted = await db
    .insert(interviewSlots)
    .values({
      applicationId: app.id,
      createdByUserId: employerUserId,
      startAt,
      durationMinutes: data.durationMinutes,
      mode: data.mode,
      location: data.location || '',
      note: data.note || '',
      status: 'PROPOSED',
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  const slot = inserted[0]!;

  await createNotification({
    userId: candidate.id,
    type: 'INTERVIEW',
    title: `Interview times proposed: ${job.title}`,
    body: `${company.name} proposed ${slotWhenText(slot)}. Open JOBVANTA to accept or decline.`,
    link: `/applications?open=${app.id}`,
    dedupeKey: `interview-proposed:${slot.id}`,
  });
  return slot;
}

export async function respondToInterviewSlot(input: {
  app: ApplicationRow;
  job: JobRow;
  candidate: SlotCandidate;
  company: CompanyRow;
  slotId: string;
  action: 'ACCEPT' | 'DECLINE';
}): Promise<{ slot: InterviewSlotRow; application: ApplicationRow }> {
  const { app, job, candidate, company, slotId, action } = input;
  const db = await getDb();
  const rows = await db
    .select()
    .from(interviewSlots)
    .where(and(eq(interviewSlots.id, slotId), eq(interviewSlots.applicationId, app.id)))
    .limit(1);
  const existing = rows[0];
  if (!existing) throw new ApiError(404, 'Interview time not found.');
  if (existing.status !== 'PROPOSED') {
    throw new ApiError(409, `This time is already ${(INTERVIEW_SLOT_STATUS_LABELS[existing.status] ?? existing.status).toLowerCase()}. Ask the employer to propose a new time.`);
  }
  if (existing.startAt.getTime() <= Date.now()) {
    throw new ApiError(409, 'This interview time has already passed. Ask the employer to propose a new time.');
  }
  const now = new Date();

  if (action === 'DECLINE') {
    const updated = await db
      .update(interviewSlots)
      .set({ status: 'DECLINED', respondedAt: now, updatedAt: now })
      .where(eq(interviewSlots.id, existing.id))
      .returning();
    const slot = updated[0]!;
    await createNotification({
      userId: company.userId,
      type: 'MESSAGE',
      title: `Interview time declined: ${candidate.name} — ${job.title}`,
      body: `${candidate.name} declined ${slotWhenText(slot)}. Propose another time or message the candidate.`,
      link: `/employer/applications?open=${app.id}`,
      dedupeKey: `interview-declined:${slot.id}`,
    });
    return { slot, application: app };
  }

  // Accept: confirm this slot, withdraw the others, and move the application to Interview Scheduled.
  const confirmed = await db
    .update(interviewSlots)
    .set({ status: 'CONFIRMED', respondedAt: now, updatedAt: now })
    .where(eq(interviewSlots.id, existing.id))
    .returning();
  const slot = confirmed[0]!;
  await db
    .update(interviewSlots)
    .set({ status: 'CANCELLED', updatedAt: now })
    .where(and(eq(interviewSlots.applicationId, app.id), eq(interviewSlots.status, 'PROPOSED'), ne(interviewSlots.id, slot.id)));
  const updatedApp = await db
    .update(applications)
    .set({ status: 'INTERVIEW_SCHEDULED', interviewAt: slot.startAt, interviewReminderSent: false, updatedAt: now })
    .where(eq(applications.id, app.id))
    .returning();
  const application = updatedApp[0] ?? app;

  await createNotification({
    userId: company.userId,
    type: 'MESSAGE',
    title: `Interview confirmed: ${candidate.name} — ${job.title}`,
    body: `${candidate.name} accepted ${slotWhenText(slot)}.`,
    link: `/employer/applications?open=${app.id}`,
    dedupeKey: `interview-confirmed:${slot.id}`,
  });
  return { slot, application };
}

export async function cancelInterviewSlot(input: {
  app: ApplicationRow;
  job: JobRow;
  candidate: SlotCandidate;
  company: CompanyRow;
  slotId: string;
}): Promise<InterviewSlotRow> {
  const { app, job, candidate, company, slotId } = input;
  const db = await getDb();
  const rows = await db
    .select()
    .from(interviewSlots)
    .where(and(eq(interviewSlots.id, slotId), eq(interviewSlots.applicationId, app.id)))
    .limit(1);
  const existing = rows[0];
  if (!existing) throw new ApiError(404, 'Interview time not found.');
  if (existing.status === 'CONFIRMED') {
    throw new ApiError(409, 'This interview is already confirmed. Message the candidate to reschedule or withdraw it.');
  }
  if (existing.status !== 'PROPOSED') {
    throw new ApiError(409, 'This interview time can no longer be withdrawn.');
  }
  const now = new Date();
  const updated = await db
    .update(interviewSlots)
    .set({ status: 'CANCELLED', updatedAt: now })
    .where(eq(interviewSlots.id, existing.id))
    .returning();
  const slot = updated[0]!;
  await createNotification({
    userId: candidate.id,
    type: 'INTERVIEW',
    title: `Interview time withdrawn: ${job.title}`,
    body: `${company.name} withdrew the proposed time ${slotWhenText(slot)}. You can ignore it; the employer may propose another time.`,
    link: `/applications?open=${app.id}`,
    dedupeKey: `interview-cancelled:${slot.id}`,
  });
  return slot;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line: string): string {
  if (line.length <= 73) return line;
  const parts: string[] = [line.slice(0, 73)];
  let rest = line.slice(73);
  while (rest.length > 0) {
    parts.push(` ${rest.slice(0, 72)}`);
    rest = rest.slice(72);
  }
  return parts.join('\r\n');
}

function icsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/** Build an RFC 5545 calendar file for one interview time. */
export function buildInterviewIcs(input: { slot: InterviewSlotRow; jobTitle: string; companyName: string; candidateName: string }): string {
  const { slot, jobTitle, companyName, candidateName } = input;
  const end = new Date(slot.startAt.getTime() + slot.durationMinutes * 60_000);
  const modeLabel = INTERVIEW_SLOT_MODE_LABELS[slot.mode] ?? slot.mode;
  const location = slot.location || `${modeLabel} interview`;
  const description = [
    `Interview for ${jobTitle} with ${companyName}.`,
    `Mode: ${modeLabel}`,
    slot.location ? `Location / link: ${slot.location}` : '',
    slot.note ? `Note: ${slot.note}` : '',
    `Candidate: ${candidateName}`,
    'Scheduled through JOBVANTA.',
  ]
    .filter(Boolean)
    .join('\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//JOBVANTA//Interview Scheduling//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:interview-slot-${slot.id}@jobvanta`,
    `DTSTAMP:${icsUtc(new Date())}`,
    `DTSTART:${icsUtc(slot.startAt)}`,
    `DTEND:${icsUtc(end)}`,
    `SUMMARY:${escapeIcsText(`Interview: ${jobTitle} at ${companyName}`)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `STATUS:${slot.status === 'CONFIRMED' ? 'CONFIRMED' : 'TENTATIVE'}`,
    `SEQUENCE:${slot.status === 'CONFIRMED' ? 1 : 0}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}
