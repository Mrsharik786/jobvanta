import crypto from 'node:crypto';
import { and, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, jobs, notifications, savedJobs, users } from '@/db/schema';
import { normalizeProfile, normalizeSettings } from './schemas';
import { sendEmail } from './email';
import { sendPushToUser } from './push';
import { scoreJob, isProfileMatchable } from './jobs/match';
import type { JobRow } from '@/db/schema';
import type { NotificationSettings } from './types';
import { formatDate, formatDateTime } from './utils';

export type NotificationType =
  | 'NEW_MATCH'
  | 'BETTER_MATCH'
  | 'JOB_UPDATE'
  | 'JOB_CLOSED'
  | 'DEADLINE'
  | 'INTERVIEW'
  | 'MESSAGE'
  | 'INDUSTRY'
  | 'SYSTEM';

const TYPE_SETTING: Record<NotificationType, keyof NotificationSettings | null> = {
  NEW_MATCH: 'newMatches',
  BETTER_MATCH: 'newMatches',
  JOB_UPDATE: 'jobUpdates',
  JOB_CLOSED: 'jobUpdates',
  DEADLINE: 'deadlines',
  INTERVIEW: 'interviews',
  MESSAGE: 'messages',
  INDUSTRY: 'industryUpdates',
  SYSTEM: null,
};

function jobRowToMatchJob(row: JobRow) {
  return {
    id: row.id,
    source: row.source,
    sourceId: row.sourceId,
    sourceName: row.sourceName,
    sourceUrl: row.sourceUrl,
    applicationUrl: row.applicationUrl,
    title: row.title,
    companyName: row.companyName,
    companyLogo: row.companyLogo,
    description: row.description,
    location: row.location,
    isRemote: row.isRemote,
    workplaceType: row.workplaceType as 'REMOTE' | 'HYBRID' | 'ONSITE' | 'UNKNOWN',
    employmentType: row.employmentType as never,
    experienceLevel: row.experienceLevel as never,
    educationRequirement: row.educationRequirement as never,
    minYears: row.minYears,
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    salaryCurrency: row.salaryCurrency,
    salaryPeriod: row.salaryPeriod,
    salaryRaw: row.salaryRaw,
    salaryAnnualUsdMin: row.salaryAnnualUsdMin,
    salaryAnnualUsdMax: row.salaryAnnualUsdMax,
    skillsRequired: row.skillsRequired ?? [],
    skillsPreferred: row.skillsPreferred ?? [],
    requirements: row.requirements ?? [],
    benefits: row.benefits ?? [],
    industry: row.industry,
    category: row.category,
    tags: row.tags ?? [],
    postedAt: row.postedAt ? row.postedAt.toISOString() : null,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    discoveredAt: row.discoveredAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    isActive: row.isActive,
    status: row.status,
    employerId: row.employerId,
    fingerprint: row.fingerprint,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  dedupeKey?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Create an in-app notification and, when the user chose instant delivery,
 * send it by email or browser push if those channels are configured.
 */
export async function createNotification(input: CreateNotificationInput): Promise<string | null> {
  const db = await getDb();
  const userRows = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
  const user = userRows[0];
  if (!user) return null;
  const settings = normalizeSettings(user.settings).notifications;
  const settingKey = TYPE_SETTING[input.type];
  if (settingKey && settings[settingKey] === false) return null;

  const inserted = await db
    .insert(notifications)
    .values({
      userId: input.userId,
      type: input.type,
      title: input.title.slice(0, 180),
      body: input.body.slice(0, 1000),
      link: input.link || '',
      dedupeKey: input.dedupeKey || null,
    })
    .onConflictDoNothing({ target: notifications.dedupeKey })
    .returning({ id: notifications.id });
  const notificationId = inserted[0]?.id;
  if (!notificationId) return null;

  if (settings.frequency === 'INSTANT') {
    const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');
    const link = input.link ? `${appUrl}${input.link.startsWith('/') ? input.link : `/${input.link}`}` : appUrl;
    const tasks: Promise<void>[] = [];
    if (settings.email) {
      tasks.push(
        (async () => {
          const ok = await sendEmail({
            to: user.email,
            subject: `JOBVANTA · ${input.title}`,
            text: `${input.body}${input.link ? `\n\nOpen in JOBVANTA: ${link}` : ''}\n\nManage notifications: ${appUrl}/settings`,
          });
          if (ok) await db.update(notifications).set({ emailSentAt: new Date() }).where(eq(notifications.id, notificationId));
        })(),
      );
    }
    if (settings.push) {
      tasks.push(
        (async () => {
          const count = await sendPushToUser(input.userId, { title: input.title, body: input.body, url: input.link || '/home' });
          if (count > 0) await db.update(notifications).set({ pushSentAt: new Date() }).where(eq(notifications.id, notificationId));
        })(),
      );
    }
    await Promise.allSettled(tasks);
  }
  return notificationId;
}

async function savedUserIdsForJob(jobId: string): Promise<string[]> {
  const db = await getDb();
  const saved = await db.select({ userId: savedJobs.userId }).from(savedJobs).where(eq(savedJobs.jobId, jobId));
  const apps = await db.select({ userId: applications.userId }).from(applications).where(eq(applications.jobId, jobId));
  return Array.from(new Set([...saved.map((s) => s.userId), ...apps.map((a) => a.userId)]));
}

export async function notifyUsersAboutNewJobs(jobIds: string[], maxPerUser = 3): Promise<number> {
  if (jobIds.length === 0) return 0;
  const db = await getDb();
  const rows = await db
    .select()
    .from(jobs)
    .where(and(inArray(jobs.id, jobIds.slice(0, 400)), eq(jobs.status, 'ACTIVE')))
    .orderBy(desc(jobs.discoveredAt));
  if (rows.length === 0) return 0;
  const userRows = await db.select().from(users).where(and(inArray(users.role, ['USER', 'ADMIN']), eq(users.onboarded, true)));
  const scoreableJobs = rows.map(jobRowToMatchJob);
  let created = 0;

  for (const userRow of userRows) {
    const profile = normalizeProfile(userRow.profile);
    if (!isProfileMatchable(profile)) continue;
    const scored = scoreableJobs
      .map((job) => ({ job, match: scoreJob(profile, job) }))
      .filter((x): x is { job: (typeof scoreableJobs)[number]; match: NonNullable<ReturnType<typeof scoreJob>> } => Boolean(x.match) && x.match!.score >= 72)
      .sort((a, b) => b.match.score - a.match.score)
      .slice(0, maxPerUser);
    for (const { job, match } of scored) {
      const id = await createNotification({
        userId: userRow.id,
        type: 'NEW_MATCH',
        title: `${match.score}% match: ${job.title}`,
        body: `${job.companyName} · ${job.location}. ${match.reasons[0] || 'New listing matches your profile.'}`,
        link: `/jobs/${job.id}`,
        dedupeKey: `new-match:${userRow.id}:${job.id}`,
      });
      if (id) created += 1;
    }
  }
  return created;
}

export async function notifySavedJobUpdated(job: JobRow, changes: string[]): Promise<void> {
  if (changes.length === 0) return;
  const userIds = await savedUserIdsForJob(job.id);
  if (userIds.length === 0) return;
  const signature = crypto.createHash('sha1').update(changes.join('|')).digest('hex').slice(0, 10);
  for (const userId of userIds) {
    await createNotification({
      userId,
      type: 'JOB_UPDATE',
      title: `Saved job updated: ${job.title}`,
      body: `${job.companyName} · Updated: ${changes.join(', ')}.`,
      link: `/jobs/${job.id}`,
      dedupeKey: `job-update:${job.id}:${userId}:${signature}`,
    });
  }
}

export async function notifyJobClosed(job: { id: string; title: string; companyName: string }): Promise<void> {
  const userIds = await savedUserIdsForJob(job.id);
  for (const userId of userIds) {
    await createNotification({
      userId,
      type: 'JOB_CLOSED',
      title: `Listing closed: ${job.title}`,
      body: `${job.companyName} is no longer accepting applications for this listing in JOBVANTA.`,
      link: `/jobs/${job.id}`,
      dedupeKey: `job-closed:${job.id}:${userId}`,
    });
  }
}

export async function notifyEmployerNewApplication(input: {
  employerUserId: string;
  jobId: string;
  jobTitle: string;
  candidateName: string;
  applicationId: string;
}): Promise<void> {
  await createNotification({
    userId: input.employerUserId,
    type: 'MESSAGE',
    title: `New application: ${input.jobTitle}`,
    body: `${input.candidateName} applied through JOBVANTA. Review the application and resume in your employer dashboard.`,
    link: `/employer/applications`,
    dedupeKey: `new-application:${input.applicationId}`,
  });
}

export async function notifyCandidateMessage(input: {
  candidateUserId: string;
  companyName: string;
  subject: string;
  applicationId?: string | null;
}): Promise<void> {
  await createNotification({
    userId: input.candidateUserId,
    type: 'MESSAGE',
    title: `Message from ${input.companyName}`,
    body: input.subject,
    link: input.applicationId ? `/applications?open=${input.applicationId}` : '/applications',
    dedupeKey: `candidate-message:${input.applicationId || input.candidateUserId}:${input.subject}`,
  });
}

/** Scheduled reminders: application deadlines, upcoming interviews, and email digests. */
export async function runReminderJob(): Promise<{ deadlines: number; interviews: number; digests: number }> {
  const db = await getDb();
  const now = new Date();
  let deadlines = 0;
  let interviews = 0;
  let digests = 0;

  const dueReminders = await db
    .select({ app: applications, job: jobs })
    .from(applications)
    .leftJoin(jobs, eq(jobs.id, applications.jobId))
    .where(and(lte(applications.reminderAt, now), eq(applications.reminderSent, false)))
    .limit(100);

  for (const { app, job } of dueReminders) {
    if (!app.reminderAt) continue;
    await createNotification({
      userId: app.userId,
      type: 'DEADLINE',
      title: `Application reminder: ${job?.title || 'Tracked application'}`,
      body: `Your reminder for ${job?.companyName || 'this application'} was set for ${formatDate(app.reminderAt)}. Current status: ${app.status.replace(/_/g, ' ').toLowerCase()}.`,
      link: `/applications?open=${app.id}`,
      dedupeKey: `deadline:${app.id}:${app.reminderAt.toISOString()}`,
    });
    await db.update(applications).set({ reminderSent: true }).where(eq(applications.id, app.id));
    deadlines += 1;
  }

  const soon = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const upcoming = await db
    .select({ app: applications, job: jobs })
    .from(applications)
    .leftJoin(jobs, eq(jobs.id, applications.jobId))
    .where(
      and(
        gte(applications.interviewAt, now),
        lte(applications.interviewAt, soon),
        eq(applications.interviewReminderSent, false),
        eq(applications.status, 'INTERVIEW_SCHEDULED'),
      ),
    )
    .limit(100);
  for (const { app, job } of upcoming) {
    if (!app.interviewAt) continue;
    await createNotification({
      userId: app.userId,
      type: 'INTERVIEW',
      title: `Interview soon: ${job?.title || 'Upcoming interview'}`,
      body: `Your interview with ${job?.companyName || app.recruiterName || 'the employer'} is scheduled for ${formatDateTime(app.interviewAt)}.`,
      link: `/applications?open=${app.id}`,
      dedupeKey: `interview-reminder:${app.id}:${app.interviewAt.toISOString()}`,
    });
    await db.update(applications).set({ interviewReminderSent: true }).where(eq(applications.id, app.id));
    interviews += 1;
  }

  // Email digest for users who chose daily or weekly frequency.
  const digestUsers = await db.select().from(users).where(inArray(users.role, ['USER', 'ADMIN']));
  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  for (const userRow of digestUsers) {
    const settings = normalizeSettings(userRow.settings).notifications;
    if (settings.frequency === 'INSTANT') continue;
    const pending = await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, userRow.id), isNull(notifications.emailSentAt), isNull(notifications.readAt)))
      .orderBy(desc(notifications.createdAt))
      .limit(15);
    if (pending.length === 0 || !settings.email) continue;
    const text = [
      `Hi ${userRow.name},`,
      '',
      `Here is your ${settings.frequency.toLowerCase()} JOBVANTA digest:`,
      '',
      ...pending.map((n) => `• ${n.title}\n  ${n.body}${n.link ? `\n  ${appUrl}${n.link}` : ''}`),
      '',
      `Change frequency or turn off email in Settings: ${appUrl}/settings`,
    ].join('\n');
    const ok = await sendEmail({ to: userRow.email, subject: `JOBVANTA ${settings.frequency.toLowerCase()} digest · ${pending.length} update${pending.length === 1 ? '' : 's'}`, text });
    if (ok) {
      await db.update(notifications).set({ emailSentAt: new Date() }).where(inArray(notifications.id, pending.map((n) => n.id)));
      digests += 1;
    }
  }

  return { deadlines, interviews, digests };
}

/** Mark a single notification read, or all notifications when id is omitted. */
export async function markNotificationsRead(userId: string, id?: string): Promise<void> {
  const db = await getDb();
  if (id) await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, userId), eq(notifications.id, id)));
  else await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
}

export { sql };
