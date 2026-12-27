'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, Lock, Play, RefreshCw, Unlock } from 'lucide-react';
import { Alert } from './ui';
import { cn, formatDateTime, timeAgo } from '@/lib/utils';

interface UpdaterStatusData {
  enabled: boolean;
  started: boolean;
  running: boolean;
  intervalMinutes: number;
  startedAt: string | null;
  lastTickAt: string | null;
  lastRunAt: string | null;
  lastInserted: number | null;
  lastError: string | null;
}

interface UpdaterLockData {
  held: boolean;
  owner?: string;
  acquiredAt?: string;
  expiresAt?: string;
}

interface UpdaterLastRunData {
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

interface DiscoveryRunRow {
  id: string;
  source: string;
  trigger: string;
  status: string;
  fetched: number;
  inserted: number;
  updated: number;
  closed: number;
  skipped: number;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
}

interface UpdaterState {
  status: UpdaterStatusData;
  lock: UpdaterLockData;
  lastRun: UpdaterLastRunData | null;
  lastSuccessAt: string | null;
  due: boolean;
  recentRuns: DiscoveryRunRow[];
}

interface RunResult {
  ran: boolean;
  reason: string;
  inserted?: number;
  updated?: number;
  closed?: number;
  skipped?: number;
  error?: string | null;
}

interface Notice {
  tone: 'success' | 'info' | 'warning' | 'error';
  text: string;
}

const SUCCESS_BADGE = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300';
const WARNING_BADGE = 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';

function runNotice(result: RunResult): Notice {
  if (result.ran) {
    return {
      tone: 'success',
      text: `Update finished: ${result.inserted ?? 0} new, ${result.updated ?? 0} updated, ${result.closed ?? 0} closed, ${result.skipped ?? 0} skipped.`,
    };
  }
  if (result.reason === 'locked') {
    return { tone: 'warning', text: 'Another update is running. The lock is held, so this run did not start. Try again when the lock is free.' };
  }
  if (result.reason === 'already_running') {
    return { tone: 'warning', text: 'An update is already running on this server. Try again when it finishes.' };
  }
  if (result.reason === 'not_due') {
    return { tone: 'info', text: 'The updater is not due yet. No run was needed.' };
  }
  if (result.reason === 'disabled') {
    return { tone: 'warning', text: 'The automatic updater is off.' };
  }
  return { tone: 'error', text: `The updater could not run: ${result.error || 'unknown error'}` };
}

function lockRemaining(expiresAt?: string): string {
  if (!expiresAt) return '';
  const ms = Date.parse(expiresAt) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return 'expires now';
  return `expires in about ${Math.max(1, Math.round(ms / 60000))} min`;
}

function triggerLabel(trigger: string): string {
  const labels: Record<string, string> = { auto: 'Automatic', admin: 'Admin', cron: 'Cron', worker: 'Worker', manual: 'Manual' };
  return labels[trigger] ?? trigger;
}

function runStatusBadge(status: string): string {
  if (status === 'SUCCESS') return SUCCESS_BADGE;
  if (status === 'FAILED') return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300';
  if (status === 'RUNNING') return WARNING_BADGE;
  return 'bg-soft text-muted';
}

function lockOwnerLabel(owner?: string): string {
  if (!owner) return '—';
  const pid = owner.split('-')[0];
  return pid ? `App process ${pid}` : owner;
}

export function AdminUpdater() {
  const [data, setData] = useState<UpdaterState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/updater', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not load the updater state.');
      setData(json as UpdaterState);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the updater state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function runNow() {
    setBusy(true);
    setError('');
    setNotice(null);
    try {
      const res = await fetch('/api/admin/updater', { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not start the updater.');
      if (json?.status) setData(json as UpdaterState);
      else await load();
      setNotice(runNotice((json?.result as RunResult | undefined) ?? { ran: false, reason: 'error', error: 'No result returned.' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the updater.');
    } finally {
      setBusy(false);
    }
  }

  const updateActive = Boolean(data && (data.lock.held || data.status.running));
  const runDisabled = busy || loading || !data || updateActive;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <Link href="/admin" className="btn btn-secondary btn-sm">
          <ArrowLeft size={14} /> Admin Panel
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={load} disabled={loading || busy} className="btn btn-secondary btn-sm">
            {loading && data ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
          </button>
          <button
            type="button"
            onClick={runNow}
            disabled={runDisabled}
            title={updateActive ? 'An update is running now' : 'Run the job updater now'}
            className="btn btn-primary btn-sm"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
            {busy ? 'Running…' : 'Run now'}
          </button>
        </div>
      </div>

      {error && <Alert tone="error" className="mb-4">{error}</Alert>}
      {notice && <Alert tone={notice.tone} className="mb-4">{notice.text}</Alert>}
      {updateActive && !busy && (
        <Alert tone="warning" className="mb-4">
          An update is running now. Run now is disabled until the lock is free.
        </Alert>
      )}

      {loading && !data && (
        <div className="card flex items-center justify-center gap-2 px-6 py-16 text-sm text-muted">
          <Loader2 size={17} className="animate-spin text-brand" /> Loading…
        </div>
      )}

      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-3">
            <section className="card p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-ink">Last run</h2>
                {data.lastRun ? (
                  <span className={cn('badge shrink-0', data.lastRun.ok ? SUCCESS_BADGE : WARNING_BADGE)}>
                    {data.lastRun.ok ? 'Success' : 'Finished with errors'}
                  </span>
                ) : (
                  <span className="badge shrink-0 bg-soft text-muted">No runs yet</span>
                )}
              </div>
              {data.lastRun ? (
                <>
                  <p className="font-display text-xl font-extrabold tracking-tight text-ink">{formatDateTime(data.lastRun.finishedAt)}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {timeAgo(data.lastRun.finishedAt)} · started {formatDateTime(data.lastRun.startedAt)}
                  </p>
                  <dl className="mt-4 space-y-2 text-xs">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">Started by</dt>
                      <dd className="min-w-0 truncate text-right font-semibold text-ink">
                        {data.lastRun.trigger === 'admin' ? `Admin run${data.lastRun.actorEmail ? ` (${data.lastRun.actorEmail})` : ''}` : 'Automatic updater'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">New jobs</dt><dd className="font-semibold text-ink">{data.lastRun.inserted}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">Updated</dt><dd className="font-semibold text-ink">{data.lastRun.updated}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">Closed</dt><dd className="font-semibold text-ink">{data.lastRun.closed}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">Skipped</dt><dd className="font-semibold text-ink">{data.lastRun.skipped}</dd></div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">Sources</dt>
                      <dd className="font-semibold text-ink">{data.lastRun.sourcesTotal} in run · {data.lastRun.sourcesFailed} failed</dd>
                    </div>
                  </dl>
                  {data.lastRun.error && (
                    <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                      {data.lastRun.error}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm leading-relaxed text-muted">
                  The updater has not recorded a run yet. The automatic updater runs shortly after startup and then every {data.status.intervalMinutes} minutes. Use Run now to start a run.
                </p>
              )}
            </section>

            <section className="card p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                  {data.lock.held ? <Lock size={15} className="text-amber-600" /> : <Unlock size={15} className="text-emerald-600" />} Lock status
                </h2>
                <span className={cn('badge shrink-0', data.lock.held ? WARNING_BADGE : SUCCESS_BADGE)}>{data.lock.held ? 'Held' : 'Free'}</span>
              </div>
              {data.lock.held ? (
                <>
                  <p className="font-display text-xl font-extrabold tracking-tight text-ink">Update in progress</p>
                  <p className="mt-0.5 text-xs text-muted">Lock {lockRemaining(data.lock.expiresAt)}</p>
                  <dl className="mt-4 space-y-2 text-xs">
                    <div className="flex justify-between gap-3"><dt className="text-muted">Locked at</dt><dd className="font-semibold text-ink">{formatDateTime(data.lock.acquiredAt)}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted">Expires</dt><dd className="font-semibold text-ink">{formatDateTime(data.lock.expiresAt)}</dd></div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">Owner</dt>
                      <dd className="truncate font-mono text-[11px] font-semibold text-ink" title={data.lock.owner}>{lockOwnerLabel(data.lock.owner)}</dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-[11px] leading-relaxed text-muted">
                    This lock stops two app instances from syncing at the same time. It is released when the run ends or when the lease expires.
                  </p>
                </>
              ) : (
                <p className="text-sm leading-relaxed text-muted">
                  No update is running. The updater takes this lock for each run, so two app instances do not sync at the same time. If a run stops, the lock expires on its own after 15 minutes.
                </p>
              )}
            </section>

            <section className="card p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-ink">Automatic updater</h2>
                <span className={cn('badge shrink-0', data.status.enabled ? SUCCESS_BADGE : 'bg-soft text-muted')}>{data.status.enabled ? 'On' : 'Off'}</span>
              </div>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">This server</dt>
                  <dd className="font-semibold text-ink">{data.status.started ? 'Scheduler started' : 'Scheduler not started'}</dd>
                </div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Interval</dt><dd className="font-semibold text-ink">Every {data.status.intervalMinutes} min</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Last check</dt><dd className="font-semibold text-ink">{data.status.lastTickAt ? formatDateTime(data.status.lastTickAt) : '—'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Next automatic run</dt><dd className="font-semibold text-ink">{data.due ? 'Due on next check' : 'Not due yet'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Last successful sync</dt><dd className="font-semibold text-ink">{data.lastSuccessAt ? formatDateTime(data.lastSuccessAt) : '—'}</dd></div>
              </dl>
              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                The automatic run checks again every {data.status.intervalMinutes} minutes and syncs when the last successful discovery is older than that. Run now works even when the schedule is off, and it uses the same lock.
              </p>
            </section>
          </div>

          <section className="card p-5">
            <h2 className="mb-1 font-display text-base font-bold text-ink">Recent discovery runs</h2>
            <p className="mb-3 text-xs text-muted">One row per source for each run. This list includes automatic, admin, cron, and worker runs.</p>
            {data.recentRuns.length === 0 ? (
              <p className="text-sm text-muted">No discovery runs recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[11px] uppercase tracking-wide text-muted">
                    <tr>
                      <th className="pb-2 pr-3">Started</th>
                      <th className="pb-2 pr-3">Trigger</th>
                      <th className="pb-2 pr-3">Source</th>
                      <th className="pb-2 pr-3">Status</th>
                      <th className="pb-2 pr-3">New</th>
                      <th className="pb-2 pr-3">Updated</th>
                      <th className="pb-2 pr-3">Closed</th>
                      <th className="pb-2 pr-3">Skipped</th>
                      <th className="pb-2">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.recentRuns.map((run) => (
                      <tr key={run.id}>
                        <td className="whitespace-nowrap py-2 pr-3 text-muted">{formatDateTime(run.startedAt)}</td>
                        <td className="py-2 pr-3 text-muted">{triggerLabel(run.trigger)}</td>
                        <td className="py-2 pr-3 font-semibold text-ink">{run.source}</td>
                        <td className="py-2 pr-3"><span className={cn('badge', runStatusBadge(run.status))}>{run.status}</span></td>
                        <td className="py-2 pr-3">{run.inserted}</td>
                        <td className="py-2 pr-3">{run.updated}</td>
                        <td className="py-2 pr-3">{run.closed}</td>
                        <td className="py-2 pr-3">{run.skipped}</td>
                        <td className="max-w-[320px] truncate py-2 text-muted" title={run.error || ''}>{run.error || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
