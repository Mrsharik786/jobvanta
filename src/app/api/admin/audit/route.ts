import { NextRequest } from 'next/server';
import { desc, ilike, or, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import { auditLogs } from '@/db/schema';
import { errorResponse, jsonOk, requireApiRole, verifySameOrigin } from '@/lib/api';

export async function GET(req: NextRequest) {
  try {
    await requireApiRole(['ADMIN']);
    verifySameOrigin(req);
    const q = (new URL(req.url).searchParams.get('q') || '').trim().slice(0, 80);
    const db = await getDb();
    let where: SQL | undefined;
    if (q) {
      const like = `%${q}%`;
      where = or(ilike(auditLogs.action, like), ilike(auditLogs.actorEmail, like), ilike(auditLogs.targetType, like))!;
    }
    const base = db.select().from(auditLogs);
    const rows = await (where ? base.where(where) : base).orderBy(desc(auditLogs.createdAt)).limit(150);
    return jsonOk({ logs: rows }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
