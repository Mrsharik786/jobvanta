import { NextResponse, type NextRequest } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, jobs, notifications, outreachMessages, resumes, savedJobs } from '@/db/schema';
import { errorResponse, getClientIp, requireApiUser, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function GET(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    await enforceRateLimit('data-export', user.id, 5, 3600);
    const db = await getDb();
    const [userResumes, userApps, userSaved, userNotifications, userMessages] = await Promise.all([
      db.select().from(resumes).where(eq(resumes.userId, user.id)),
      db
        .select({ app: applications, jobTitle: jobs.title, jobCompany: jobs.companyName, jobSource: jobs.source, jobUrl: jobs.applicationUrl })
        .from(applications)
        .leftJoin(jobs, eq(jobs.id, applications.jobId))
        .where(eq(applications.userId, user.id))
        .orderBy(desc(applications.updatedAt)),
      db.select({ jobId: savedJobs.jobId, createdAt: savedJobs.createdAt }).from(savedJobs).where(eq(savedJobs.userId, user.id)),
      db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(200),
      db.select().from(outreachMessages).where(eq(outreachMessages.candidateUserId, user.id)).orderBy(desc(outreachMessages.createdAt)).limit(200),
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      account: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        plan: user.plan,
        headline: user.headline,
        location: user.location,
        phone: user.phone,
        createdAt: user.createdAt,
      },
      profile: user.profile,
      settings: user.settings,
      resumes: userResumes.map((r) => ({
        id: r.id,
        name: r.name,
        filename: r.filename,
        mimeType: r.mimeType,
        sizeBytes: r.sizeBytes,
        isPrimary: r.isPrimary,
        source: r.source,
        atsScore: r.atsScore,
        createdAt: r.createdAt,
        rawText: r.rawText,
        parsedData: r.parsedData,
        note: 'The original uploaded file is not included in this JSON export. Download it from the resume page.',
      })),
      applications: userApps.map((row) => ({
        id: row.app.id,
        status: row.app.status,
        source: row.app.source,
        job: row.jobTitle ? { title: row.jobTitle, company: row.jobCompany, source: row.jobSource, url: row.jobUrl } : null,
        coverLetter: row.app.coverLetter,
        tailoredResume: row.app.tailoredResume,
        notes: row.app.notes,
        interviewAt: row.app.interviewAt,
        recruiterName: row.app.recruiterName,
        recruiterEmail: row.app.recruiterEmail,
        reminderAt: row.app.reminderAt,
        appliedAt: row.app.appliedAt,
        createdAt: row.app.createdAt,
        updatedAt: row.app.updatedAt,
      })),
      savedJobs: userSaved,
      notifications: userNotifications.map((n) => ({ type: n.type, title: n.title, body: n.body, link: n.link, readAt: n.readAt, createdAt: n.createdAt })),
      employerMessages: userMessages.map((m) => ({ subject: m.subject, body: m.body, createdAt: m.createdAt })),
    };
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'account.export', targetType: 'user', targetId: user.id, ip: getClientIp(req) });
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="jobvanta-data-export.json"',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
