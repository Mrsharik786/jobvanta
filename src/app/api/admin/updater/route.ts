import { NextRequest } from 'next/server';
import { desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { discoveryRuns } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import {
  getLastDiscoveryFinishedAt,
  getUpdaterLastRun,
  getUpdaterLock,
  getUpdaterStatus,
  isUpdateDue,
  runAutoUpdate,
} from '@/lib/jobs/updater';

export const maxDuration = 120;

async function getUpdaterPageState() {
  const db = await getDb();
  const [status, lock, lastRun, lastSuccessAt, recentRuns] = await Promise.all([
    Promise.resolve(getUpdaterStatus()),
    getUpdaterLock(),
    getUpdaterLastRun(),
    getLastDiscoveryFinishedAt(),
    db.select().from(discoveryRuns).orderBy(desc(discoveryRuns.startedAt)).limit(20),
  ]);
  return {
    status,
    lock: lock
      ? {
          held: true,
          owner: lock.owner,
          acquiredAt: new Date(lock.acquiredAt).toISOString(),
          expiresAt: new Date(lock.expiresAt).toISOString(),
        }
      : { held: false },
    lastRun,
    lastSuccessAt: lastSuccessAt ? lastSuccessAt.toISOString() : null,
    due: isUpdateDue(lastSuccessAt),
    recentRuns,
  };
}

export async function GET() {
  try {
    await requireApiRole(['ADMIN']);
    return jsonOk(await getUpdaterPageState(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const actor = await requireApiRole(['ADMIN']);
    const run = await runAutoUpdate({ force: true, trigger: 'admin', actorEmail: actor.email });
    const result = run.ran && run.summary
      ? {
          ran: true,
          reason: run.reason,
          inserted: run.summary.inserted,
          updated: run.summary.updated,
          closed: run.summary.closed,
          skipped: run.summary.skipped,
        }
      : { ran: false, reason: run.reason, error: run.error ?? null };
    await logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'admin.updater_run',
      targetType: 'updater',
      targetId: 'updater',
      details: result,
      ip: getClientIp(req),
    });
    const state = await getUpdaterPageState();
    return jsonOk({ result, ...state }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
