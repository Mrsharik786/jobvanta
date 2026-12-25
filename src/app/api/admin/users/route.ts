import { NextRequest } from 'next/server';
import { desc, eq, ilike, or, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, resumes, users } from '@/db/schema';
import { errorResponse, jsonOk, requireApiRole, verifySameOrigin } from '@/lib/api';

export async function GET(req: NextRequest) {
  try {
    await requireApiRole(['ADMIN']);
    verifySameOrigin(req);
    const sp = new URL(req.url).searchParams;
    const q = (sp.get('q') || '').trim().slice(0, 100);
    const role = (sp.get('role') || '').trim().toUpperCase();
    const db = await getDb();
    const conds = [];
    if (q) conds.push(or(ilike(users.name, `%${q}%`), ilike(users.email, `%${q}%`))!);
    if (['USER', 'EMPLOYER', 'ADMIN'].includes(role)) conds.push(eq(users.role, role));
    const base = db.select().from(users);
    const rows = await (conds.length ? base.where(conds.length === 1 ? conds[0] : sql`${conds[0]} and ${conds[1]}`) : base).orderBy(desc(users.createdAt)).limit(250);
    const [appCounts, resumeCounts] = await Promise.all([
      db.select({ userId: applications.userId, count: sql<number>`count(*)::int` }).from(applications).groupBy(applications.userId),
      db.select({ userId: resumes.userId, count: sql<number>`count(*)::int` }).from(resumes).groupBy(resumes.userId),
    ]);
    const appMap = new Map(appCounts.map((c) => [c.userId, c.count]));
    const resumeMap = new Map(resumeCounts.map((c) => [c.userId, c.count]));
    return jsonOk(
      {
        users: rows.map((u) => ({
          id: u.id, name: u.name, email: u.email, role: u.role, plan: u.plan, onboarded: u.onboarded, suspended: u.suspended,
          headline: u.headline, location: u.location, createdAt: u.createdAt.toISOString(),
          applications: appMap.get(u.id) ?? 0, resumes: resumeMap.get(u.id) ?? 0,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
