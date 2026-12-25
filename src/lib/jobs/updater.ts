import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { discoveryRuns } from '@/db/schema';
import { runDiscovery, type DiscoverySummary } from './discover';

/**
 * Automatic job updater. It runs inside the Node.js server: shortly after
 * startup and then every AUTO_UPDATE_INTERVAL_MINUTES minutes (default 20). It
 * checks discovery_runs first, so it does not repeat a run that cron, the
 * worker, or an admin just finished. New listings go through the same
 * discovery, dedupe, alert, and follower-notification pipeline.
 */

export interface UpdaterState {
  startedAt: string | null;
  lastTickAt: string | null;
  lastRunAt: string | null;
  lastInserted: number | null;
  lastError: string | null;
}

type UpdaterGlobal = typeof globalThis & {
  __jobvantaUpdater?: {
    started: boolean;
    running: boolean;
    initialTimer: ReturnType<typeof setTimeout> | null;
    intervalTimer: ReturnType<typeof setInterval> | null;
    state: UpdaterState;
  };
};

const g = globalThis as UpdaterGlobal;

function store() {
  if (!g.__jobvantaUpdater) {
    g.__jobvantaUpdater = {
      started: false,
      running: false,
      initialTimer: null,
      intervalTimer: null,
      state: { startedAt: null, lastTickAt: null, lastRunAt: null, lastInserted: null, lastError: null },
    };
  }
  return g.__jobvantaUpdater;
}

export function updaterEnabled(): boolean {
  const value = (process.env.AUTO_UPDATER || '').trim().toLowerCase();
  return !['off', 'false', '0', 'no', 'disabled'].includes(value);
}

export function updaterIntervalMinutes(): number {
  const raw = Number(process.env.AUTO_UPDATE_INTERVAL_MINUTES ?? 20);
  return Number.isFinite(raw) ? Math.min(1440, Math.max(5, Math.round(raw))) : 20;
}

export function updaterIntervalMs(): number {
  return updaterIntervalMinutes() * 60_000;
}

/** True when no successful discovery finished inside the interval. */
export function isUpdateDue(lastFinishedAt: Date | string | null | undefined, now = Date.now(), intervalMs = updaterIntervalMs()): boolean {
  if (!lastFinishedAt) return true;
  const time = typeof lastFinishedAt === 'string' ? Date.parse(lastFinishedAt) : lastFinishedAt.getTime();
  if (!Number.isFinite(time)) return true;
  return now - time >= intervalMs;
}

export async function getLastDiscoveryFinishedAt(): Promise<Date | null> {
  const db = await getDb();
  const rows = await db
    .select({ finishedAt: discoveryRuns.finishedAt })
    .from(discoveryRuns)
    .where(eq(discoveryRuns.status, 'SUCCESS'))
    .orderBy(desc(discoveryRuns.finishedAt))
    .limit(1);
  return rows[0]?.finishedAt ?? null;
}

export async function runAutoUpdate(options?: { force?: boolean }): Promise<{ ran: boolean; reason: string; summary?: DiscoverySummary }> {
  const s = store();
  const state = s.state;
  if (s.running) return { ran: false, reason: 'already_running' };
  if (!options?.force && !updaterEnabled()) return { ran: false, reason: 'disabled' };
  s.running = true;
  try {
    if (!options?.force) {
      const last = await getLastDiscoveryFinishedAt();
      if (!isUpdateDue(last)) return { ran: false, reason: 'not_due' };
    }
    const summary = await runDiscovery({ source: 'all', trigger: 'auto' });
    const failed = summary.results.filter((result) => result.status === 'FAILED');
    const attempted = summary.results.filter((result) => result.status !== 'SKIPPED');
    state.lastRunAt = new Date().toISOString();
    state.lastInserted = summary.inserted;
    if (failed.length > 0) {
      const detail = failed
        .slice(0, 2)
        .map((result) => `${result.source}: ${(result.error || 'failed').slice(0, 80)}`)
        .join('; ');
      const prefix = attempted.length === failed.length ? 'All sources failed' : `${failed.length} source${failed.length === 1 ? '' : 's'} failed`;
      state.lastError = `${prefix} (${detail})`.slice(0, 300);
    } else {
      state.lastError = null;
    }
    return { ran: true, reason: 'updated', summary };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    state.lastError = message.slice(0, 300);
    console.error('[updater] automatic job update failed', message);
    return { ran: false, reason: 'error' };
  } finally {
    s.running = false;
  }
}

async function tick(label: string): Promise<void> {
  const s = store();
  s.state.lastTickAt = new Date().toISOString();
  const result = await runAutoUpdate();
  if (result.ran && result.summary) {
    console.log(
      `[updater] ${label}: ${result.summary.inserted} new, ${result.summary.updated} updated, ${result.summary.closed} closed across ${result.summary.results.length} sources`,
    );
  }
}

export function startAutoUpdater(): void {
  const s = store();
  if (s.started || !updaterEnabled()) return;
  s.started = true;
  s.state.startedAt = new Date().toISOString();
  const intervalMs = updaterIntervalMs();
  // Wait a few seconds after startup so the server is ready first, then check
  // whether the last successful run is older than the interval.
  s.initialTimer = setTimeout(() => {
    void tick('startup').catch((error) => console.error('[updater] startup tick failed', error));
  }, Math.min(8_000, intervalMs));
  s.intervalTimer = setInterval(() => {
    void tick('scheduled').catch((error) => console.error('[updater] scheduled tick failed', error));
  }, intervalMs);
  s.initialTimer.unref?.();
  s.intervalTimer.unref?.();
}

export function getUpdaterStatus(): UpdaterState & { enabled: boolean; started: boolean; running: boolean; intervalMinutes: number } {
  const s = store();
  return { ...s.state, started: s.started, running: s.running, enabled: updaterEnabled(), intervalMinutes: updaterIntervalMinutes() };
}
