import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { aiUsage, applications, auditLogs, companies, discoveryRuns, jobReports, jobs, resumes, users } from '@/db/schema';
import { errorResponse, jsonOk, requireApiRole } from '@/lib/api';

export async function GET() {
  try {
    await requireApiRole(['ADMIN']);
    const db = await getDb();
    const since = new Date(Date.now() - 7 * 86400000);
    const count = async (table: Parameters<typeof db.select>[0] extends never ? never : any, where?: any) => {
      const q = db.select({ count: sql<number>`count(*)::int` }).from(table);
      const rows = where ? await q.where(where) : await q;
      return rows[0]?.count ?? 0;
    };
    const [
      totalUsers,
      seekers,
      employers,
      adminCount,
      totalCompanies,
      activeJobs,
      closedJobs,
      employerJobs,
      pendingVerification,
      openReports,
      totalApplications,
      resumeCount,
      aiRequests7d,
      runs7d,
    ] = await Promise.all([
      count(users),
      count(users, eq(users.role, 'USER')),
      count(users, eq(users.role, 'EMPLOYER')),
      count(users, eq(users.role, 'ADMIN')),
      count(companies),
      count(jobs, eq(jobs.status, 'ACTIVE')),
      count(jobs, eq(jobs.status, 'CLOSED')),
      count(jobs, eq(jobs.source, 'employer')),
      count(companies, eq(companies.verificationStatus, 'PENDING')),
      count(jobReports, eq(jobReports.status, 'OPEN')),
      count(applications),
      count(resumes),
      count(aiUsage, gte(aiUsage.createdAt, since)),
      count(discoveryRuns, gte(discoveryRuns.startedAt, since)),
    ]);

    const [bySource, byIndustry, recentRuns, recentAudit, recentReports, aiByProvider, recentUsers, topSkills] = await Promise.all([
      db.select({ source: jobs.source, count: sql<number>`count(*)::int` }).from(jobs).where(eq(jobs.status, 'ACTIVE')).groupBy(jobs.source).orderBy(desc(sql`count(*)`)),
      db.select({ industry: jobs.industry, count: sql<number>`count(*)::int` }).from(jobs).where(eq(jobs.status, 'ACTIVE')).groupBy(jobs.industry).orderBy(desc(sql`count(*)`)).limit(10),
      db.select().from(discoveryRuns).orderBy(desc(discoveryRuns.startedAt)).limit(12),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(15),
      db
        .select({ report: jobReports, jobTitle: jobs.title, companyName: jobs.companyName, reporter: users.name })
        .from(jobReports)
        .innerJoin(jobs, eq(jobs.id, jobReports.jobId))
        .innerJoin(users, eq(users.id, jobReports.userId))
        .orderBy(desc(jobReports.createdAt))
        .limit(10),
      db.select({ provider: aiUsage.provider, requests: sql<number>`count(*)::int`, tokens: sql<number>`coalesce(sum(${aiUsage.tokensIn} + ${aiUsage.tokensOut}), 0)::int` }).from(aiUsage).where(gte(aiUsage.createdAt, since)).groupBy(aiUsage.provider),
      db.select({ id: users.id, name: users.name, email: users.email, role: users.role, suspended: users.suspended, createdAt: users.createdAt }).from(users).orderBy(desc(users.createdAt)).limit(8),
      db.select({ skills: jobs.skillsRequired }).from(jobs).where(eq(jobs.status, 'ACTIVE')).limit(300),
    ]);

    const skillCounts = new Map<string, number>();
    for (const row of topSkills) {
      for (const skill of row.skills ?? []) skillCounts.set(skill, (skillCounts.get(skill) ?? 0) + 1);
    }
    const topSkillList = Array.from(skillCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([skill, count]) => ({ skill, count }));

    return jsonOk(
      {
        counts: {
          totalUsers, seekers, employers, admins: adminCount, companies: totalCompanies, activeJobs, closedJobs, employerJobs,
          pendingVerification, openReports, applications: totalApplications, resumes: resumeCount, aiRequests7d, discoveryRuns7d: runs7d,
        },
        bySource, byIndustry, recentRuns, recentAudit, recentReports, aiByProvider, recentUsers, topSkills: topSkillList,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
