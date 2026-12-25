import { desc, eq, gte, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, companies, discoveryRuns, jobs, resumes, users } from '@/db/schema';
import { errorResponse, jsonOk, requireApiRole } from '@/lib/api';
import { getAIProviderInfo } from '@/lib/ai/provider';
import { isEmailConfigured } from '@/lib/email';
import { isPushConfigured } from '@/lib/push';

export async function GET() {
  try {
    await requireApiRole(['ADMIN']);
    const db = await getDb();
    const start = Date.now();
    await db.execute(sql`select 1`);
    const dbLatencyMs = Date.now() - start;
    const count = async (table: any, where?: any) => {
      const q = db.select({ count: sql<number>`count(*)::int` }).from(table);
      const rows = where ? await q.where(where) : await q;
      return rows[0]?.count ?? 0;
    };
    const since24h = new Date(Date.now() - 24 * 3600000);
    const [activeJobs, usersCount, resumesCount, appsCount, companiesCount, failed24h, latestRun, lastSuccess] = await Promise.all([
      count(jobs, eq(jobs.status, 'ACTIVE')),
      count(users),
      count(resumes),
      count(applications),
      count(companies),
      (async () => {
        const rows = await db.select({ count: sql<number>`count(*)::int` }).from(discoveryRuns).where(sql`${discoveryRuns.status} in ('FAILED','SKIPPED') and ${discoveryRuns.startedAt} >= ${since24h}`);
        return rows[0]?.count ?? 0;
      })(),
      db.select().from(discoveryRuns).orderBy(desc(discoveryRuns.startedAt)).limit(1),
      db.select().from(discoveryRuns).where(eq(discoveryRuns.status, 'SUCCESS')).orderBy(desc(discoveryRuns.finishedAt)).limit(1),
    ]);
    const mem = process.memoryUsage();
    return jsonOk(
      {
        status: 'operational',
        checkedAt: new Date().toISOString(),
        database: { connected: true, engine: process.env.DATABASE_URL ? 'PostgreSQL' : 'Embedded PostgreSQL (PGlite)', latencyMs: dbLatencyMs, activeJobs, users: usersCount, resumes: resumesCount, applications: appsCount, companies: companiesCount },
        workers: {
          lastRun: latestRun[0] ? { source: latestRun[0].source, status: latestRun[0].status, startedAt: latestRun[0].startedAt, finishedAt: latestRun[0].finishedAt, error: latestRun[0].error } : null,
          lastSuccessAt: lastSuccess[0]?.finishedAt ?? null,
          failedOrSkippedLast24h: failed24h,
          cronConfigured: Boolean(process.env.CRON_SECRET),
        },
        integrations: { aiConfigured: getAIProviderInfo().configured, emailConfigured: isEmailConfigured(), pushConfigured: isPushConfigured(), sharedCacheConfigured: Boolean(process.env.UPSTASH_REDIS_REST_URL) },
        runtime: { uptimeSec: Math.round(process.uptime()), memoryUsedMb: Math.round(mem.rss / 1048576), node: process.version },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
