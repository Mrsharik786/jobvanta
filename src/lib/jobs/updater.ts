import { randomUUID } from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { discoveryRuns, platformSettings } from '@/db/schema';
import { runDiscovery, type DiscoverySummary } from './discover';

const UPDATER_LOCK_KEY = 'nomad.updaterLock';
const UPDATER_LAST_RUN_KEY = 'nomad.updaterLastRun';
const UPDATER_LOCK_TTL_MS = 15 * 60_000;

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

/** Saved result of the last updater run that actually ran. Shared by all app instances. */
export interface UpdaterLastRun {
  startedAt: string;
  finishedAt: string;
  trigger: 'auto' | 'admin';
  actorEmail: string | null;
  ok: boolean;
  inserted: number;
  updated: number;
  closed: number;
  skipped: number;
  sourcesTotal: number;
  sourcesFailed: number;
  error: string | null;
}

/** Read a stored last-run value safely; malformed rows return null. */
export function normalizeUpdaterLastRun(value: unknown): UpdaterLastRun | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.startedAt !== 'string' || typeof v.finishedAt !== 'string') return null;
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.round(x) : 0);
  return {
    startedAt: v.startedAt,
    finishedAt: v.finishedAt,
    trigger: v.trigger === 'admin' ? 'admin' : 'auto',
    actorEmail: typeof v.actorEmail === 'string' && v.actorEmail ? v.actorEmail : null,
    ok: v.ok === true,
    inserted: num(v.inserted),
    updated: num(v.updated),
    closed: num(v.closed),
    skipped: num(v.skipped),
    sourcesTotal: num(v.sourcesTotal),
    sourcesFailed: num(v.sourcesFailed),
    error: typeof v.error === 'string' && v.error ? v.error.slice(0, 300) : null,
  };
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

/**
 * Database lock shared by all app instances. One updater run holds the lock until
 * it finishes or until the lease expires, so two servers do not sync at once.
 * The insert and takeover are one atomic statement: a live lock is not replaced.
 */
export async function acquireUpdaterLock(owner: string, nowMs = Date.now()): Promise<boolean> {
  const db = await getDb();
  const value = { owner, acquiredAt: nowMs, expiresAt: nowMs + UPDATER_LOCK_TTL_MS };
  const result = await db.execute(sql`
    insert into platform_settings (key, value, updated_at)
    values (${UPDATER_LOCK_KEY}, ${JSON.stringify(value)}::jsonb, now())
    on conflict (key) do update
      set value = excluded.value, updated_at = now()
      where coalesce((platform_settings.value ->> 'expiresAt')::bigint, 0) < ${nowMs}
    returning key
  `);
  const rows = Array.isArray(result) ? result : ((result as unknown as { rows?: unknown[] }).rows ?? []);
  return rows.length > 0;
}

/** Release the updater lock only when this owner still holds it. */
export async function releaseUpdaterLock(owner: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete(platformSettings).where(and(eq(platformSettings.key, UPDATER_LOCK_KEY), sql`${platformSettings.value} ->> 'owner' = ${owner}`));
  } catch (error) {
    console.error('[updater] could not release lock', error);
  }
}

export async function getUpdaterLock(): Promise<{ owner: string; acquiredAt: number; expiresAt: number } | null> {
  const db = await getDb();
  const rows = await db.select().from(platformSettings).where(eq(platformSettings.key, UPDATER_LOCK_KEY)).limit(1);
  const value = rows[0]?.value as Partial<{ owner: string; acquiredAt: number; expiresAt: number }> | undefined;
  if (!value || typeof value.owner !== 'string' || typeof value.expiresAt !== 'number') return null;
  if (value.expiresAt <= Date.now()) return null;
  return { owner: value.owner, acquiredAt: typeof value.acquiredAt === 'number' ? value.acquiredAt : 0, expiresAt: value.expiresAt };
}

async function saveUpdaterLastRun(run: UpdaterLastRun): Promise<void> {
  try {
    const db = await getDb();
    const now = new Date();
    const value: Record<string, unknown> = { ...run };
    await db
      .insert(platformSettings)
      .values({ key: UPDATER_LAST_RUN_KEY, value, updatedAt: now })
      .onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedAt: now } });
  } catch (error) {
    console.error('[updater] could not save last run result', error);
  }
}

export async function getUpdaterLastRun(): Promise<UpdaterLastRun | null> {
  const db = await getDb();
  const rows = await db.select().from(platformSettings).where(eq(platformSettings.key, UPDATER_LAST_RUN_KEY)).limit(1);
  return normalizeUpdaterLastRun(rows[0]?.value);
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

export async function runAutoUpdate(options?: { force?: boolean; trigger?: 'auto' | 'admin'; actorEmail?: string }): Promise<{ ran: boolean; reason: string; summary?: DiscoverySummary; error?: string }> {
  const s = store();
  const state = s.state;
  if (s.running) return { ran: false, reason: 'already_running' };
  if (!options?.force && !updaterEnabled()) return { ran: false, reason: 'disabled' };
  s.running = true;
  const owner = `${process.pid}-${randomUUID()}`;
  const trigger: 'auto' | 'admin' = options?.trigger === 'admin' ? 'admin' : 'auto';
  const actorEmail = options?.actorEmail ?? null;
  let locked = false;
  let startedAt: string | null = null;
  try {
    locked = await acquireUpdaterLock(owner);
    if (!locked) return { ran: false, reason: 'locked' };
    if (!options?.force) {
      const last = await getLastDiscoveryFinishedAt();
      if (!isUpdateDue(last)) return { ran: false, reason: 'not_due' };
    }
    startedAt = new Date().toISOString();
    const summary = await runDiscovery({ source: 'all', trigger });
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
    await saveUpdaterLastRun({
      startedAt: summary.startedAt || startedAt,
      finishedAt: summary.finishedAt,
      trigger,
      actorEmail,
      ok: failed.length === 0,
      inserted: summary.inserted,
      updated: summary.updated,
      closed: summary.closed,
      skipped: summary.skipped,
      sourcesTotal: summary.results.length,
      sourcesFailed: failed.length,
      error: state.lastError,
    });
    return { ran: true, reason: 'updated', summary };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    state.lastError = message.slice(0, 300);
    console.error('[updater] automatic job update failed', message);
    if (startedAt) {
      await saveUpdaterLastRun({
        startedAt,
        finishedAt: new Date().toISOString(),
        trigger,
        actorEmail,
        ok: false,
        inserted: 0,
        updated: 0,
        closed: 0,
        skipped: 0,
        sourcesTotal: 0,
        sourcesFailed: 0,
        error: message.slice(0, 300),
      });
    }
    return { ran: false, reason: 'error', error: message.slice(0, 300) };
  } finally {
    if (locked) await releaseUpdaterLock(owner);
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

export { UPDATER_LOCK_KEY, UPDATER_LOCK_TTL_MS, UPDATER_LAST_RUN_KEY };
