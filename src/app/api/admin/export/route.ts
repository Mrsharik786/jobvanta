import { NextRequest, NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { aiUsage, auditLogs, discoveryRuns } from '@/db/schema';
import { errorResponse, requireApiRole } from '@/lib/api';
import { toCsv } from '@/lib/csv';
import { ApiError } from '@/lib/errors';

export const maxDuration = 60;

const EXPORT_LIMIT = 5000;
const EXPORT_TYPES = ['audit', 'discovery', 'ai-usage'] as const;
type ExportType = (typeof EXPORT_TYPES)[number];

/** Admin-only CSV export of the newest records. Files are generated on demand and never stored. */
export async function GET(req: NextRequest) {
  try {
    await requireApiRole(['ADMIN']);
    const type = (new URL(req.url).searchParams.get('type') || '').trim() as ExportType;
    if (!EXPORT_TYPES.includes(type)) {
      throw new ApiError(400, 'Choose an export type: audit, discovery, or ai-usage.');
    }
    const db = await getDb();
    let csv = '';
    let filename = '';

    if (type === 'audit') {
      const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(EXPORT_LIMIT);
      csv = toCsv(
        ['createdAt', 'actorEmail', 'action', 'targetType', 'targetId', 'ip', 'details'],
        rows.map((r) => [r.createdAt, r.actorEmail, r.action, r.targetType, r.targetId, r.ip, r.details]),
      );
      filename = 'jobvanta-audit.csv';
    } else if (type === 'discovery') {
      const rows = await db.select().from(discoveryRuns).orderBy(desc(discoveryRuns.startedAt)).limit(EXPORT_LIMIT);
      csv = toCsv(
        ['startedAt', 'source', 'trigger', 'status', 'fetched', 'inserted', 'updated', 'closed', 'skipped', 'durationMs', 'error'],
        rows.map((r) => [r.startedAt, r.source, r.trigger, r.status, r.fetched, r.inserted, r.updated, r.closed, r.skipped, r.durationMs, r.error]),
      );
      filename = 'jobvanta-discovery.csv';
    } else {
      const rows = await db.select().from(aiUsage).orderBy(desc(aiUsage.createdAt)).limit(EXPORT_LIMIT);
      csv = toCsv(
        ['createdAt', 'userId', 'operation', 'provider', 'model', 'tokensIn', 'tokensOut', 'durationMs', 'success', 'error'],
        rows.map((r) => [r.createdAt, r.userId, r.operation, r.provider, r.model, r.tokensIn, r.tokensOut, r.durationMs, r.success, r.error]),
      );
      filename = 'jobvanta-ai-usage.csv';
    }

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        'X-Export-Limit': String(EXPORT_LIMIT),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
