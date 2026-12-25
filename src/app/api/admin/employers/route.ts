import { desc, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, jobs, users } from '@/db/schema';
import { errorResponse, jsonOk, requireApiRole } from '@/lib/api';

export async function GET() {
  try {
    await requireApiRole(['ADMIN']);
    const db = await getDb();
    const rows = await db
      .select({ company: companies, ownerName: users.name, ownerEmail: users.email })
      .from(companies)
      .innerJoin(users, eq(users.id, companies.userId))
      .orderBy(desc(companies.createdAt))
      .limit(300);
    const jobCounts = await db.select({ employerId: jobs.employerId, count: sql<number>`count(*)::int` }).from(jobs).groupBy(jobs.employerId);
    const activeCounts = await db.select({ employerId: jobs.employerId, count: sql<number>`count(*)::int` }).from(jobs).where(eq(jobs.status, 'ACTIVE')).groupBy(jobs.employerId);
    const jobMap = new Map(jobCounts.map((r) => [r.employerId, r.count]));
    const activeMap = new Map(activeCounts.map((r) => [r.employerId, r.count]));
    return jsonOk(
      {
        employers: rows.map((r) => ({
          ...r.company,
          ownerName: r.ownerName,
          ownerEmail: r.ownerEmail,
          logoUrl: r.company.logoKey ? `/api/companies/${r.company.slug}/logo?t=${r.company.updatedAt.getTime()}` : null,
          jobCount: jobMap.get(r.company.id) ?? 0,
          activeJobs: activeMap.get(r.company.id) ?? 0,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
