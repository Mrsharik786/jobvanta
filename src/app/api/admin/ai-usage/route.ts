import { desc, gte, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { aiUsage } from '@/db/schema';
import { errorResponse, jsonOk, requireApiRole } from '@/lib/api';
import { getAIProviderInfo } from '@/lib/ai/provider';

export async function GET() {
  try {
    await requireApiRole(['ADMIN']);
    const db = await getDb();
    const since = new Date(Date.now() - 30 * 86400000);
    const [byProvider, byOperation, totals, recent, configured] = await Promise.all([
      db.select({ provider: aiUsage.provider, requests: sql<number>`count(*)::int`, failures: sql<number>`sum(case when ${aiUsage.success} then 0 else 1 end)::int`, tokens: sql<number>`coalesce(sum(${aiUsage.tokensIn} + ${aiUsage.tokensOut}), 0)::int` }).from(aiUsage).where(gte(aiUsage.createdAt, since)).groupBy(aiUsage.provider),
      db.select({ operation: aiUsage.operation, requests: sql<number>`count(*)::int`, avgMs: sql<number>`coalesce(round(avg(${aiUsage.durationMs})), 0)::int` }).from(aiUsage).where(gte(aiUsage.createdAt, since)).groupBy(aiUsage.operation).orderBy(desc(sql`count(*)`)),
      db.select({ requests: sql<number>`count(*)::int`, tokensIn: sql<number>`coalesce(sum(${aiUsage.tokensIn}), 0)::int`, tokensOut: sql<number>`coalesce(sum(${aiUsage.tokensOut}), 0)::int`, failures: sql<number>`sum(case when ${aiUsage.success} then 0 else 1 end)::int` }).from(aiUsage).where(gte(aiUsage.createdAt, since)),
      db.select({ id: aiUsage.id, operation: aiUsage.operation, provider: aiUsage.provider, model: aiUsage.model, tokensIn: aiUsage.tokensIn, tokensOut: aiUsage.tokensOut, durationMs: aiUsage.durationMs, success: aiUsage.success, error: aiUsage.error, createdAt: aiUsage.createdAt }).from(aiUsage).orderBy(desc(aiUsage.createdAt)).limit(80),
      Promise.resolve(getAIProviderInfo()),
    ]);
    return jsonOk({ configured, windowDays: 30, totals: totals[0] ?? { requests: 0, tokensIn: 0, tokensOut: 0, failures: 0 }, byProvider, byOperation, recent }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
