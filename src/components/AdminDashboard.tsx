'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity, BadgeCheck, Bot, BriefcaseBusiness, Building2, Database, Download, FileWarning, Flag, Gauge, History, Loader2, Play, RefreshCw, Save, Search, Settings2, ShieldCheck, Trash2, Users, XCircle,
} from 'lucide-react';
import { Alert, Stat } from './ui';
import { cn, formatDate, formatDateTime, timeAgo } from '@/lib/utils';

/* eslint-disable @typescript-eslint/no-explicit-any */
const TABS = [
  { id: 'overview', label: 'Overview', icon: Gauge },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'employers', label: 'Employers', icon: Building2 },
  { id: 'jobs', label: 'Jobs', icon: BriefcaseBusiness },
  { id: 'reports', label: 'Reports', icon: Flag },
  { id: 'discovery', label: 'Discovery', icon: RefreshCw },
  { id: 'integrations', label: 'Integrations', icon: Settings2 },
  { id: 'ai', label: 'AI Usage', icon: Bot },
  { id: 'settings', label: 'Platform Settings', icon: Settings2 },
  { id: 'health', label: 'System Health', icon: Activity },
  { id: 'audit', label: 'Audit Log', icon: History },
] as const;

type TabId = (typeof TABS)[number]['id'];

const VERIFY_TONE: Record<string, string> = {
  VERIFIED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  PENDING: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  REJECTED: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  UNVERIFIED: 'bg-soft text-muted',
};

export function AdminDashboard() {
  const [tab, setTab] = useState<TabId>('overview');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [settingKey, setSettingKey] = useState('');
  const [settingValue, setSettingValue] = useState('{}');
  const [limits, setLimits] = useState({ freePerDay: 25, proPerDay: 150, adminPerDay: 0 });
  const [limitsBusy, setLimitsBusy] = useState(false);

  const load = useCallback(async (which: TabId, query = '') => {
    setLoading(true);
    setError('');
    try {
      const urls: Record<TabId, string> = {
        overview: '/api/admin/overview', users: `/api/admin/users?q=${encodeURIComponent(query)}`, employers: '/api/admin/employers',
        jobs: `/api/admin/jobs?q=${encodeURIComponent(query)}${statusFilter ? `&status=${statusFilter}` : ''}`, reports: '/api/admin/reports',
        discovery: '/api/admin/discovery', integrations: '/api/admin/integrations', ai: '/api/admin/ai-usage',
        settings: '/api/admin/settings', health: '/api/admin/health', audit: `/api/admin/audit?q=${encodeURIComponent(query)}`,
      };
      const res = await fetch(urls[which], { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not load this section.');
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load this section.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    setData(null);
    setNotice('');
    setQ('');
    setStatusFilter('');
    load(tab);
  }, [tab, load]);

  const loadLimits = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/settings', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json().catch(() => ({}));
      const row = Array.isArray(json.settings) ? json.settings.find((s: any) => s.key === 'ai.limits') : null;
      const v = row && row.value && typeof row.value === 'object' ? row.value : {};
      const num = (x: any, fallback: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(10000, Math.floor(x))) : fallback);
      setLimits({ freePerDay: num(v.freePerDay, 25), proPerDay: num(v.proPerDay, 150), adminPerDay: num(v.adminPerDay, 0) });
    } catch {
      // Keep the current values when the settings request fails.
    }
  }, []);

  useEffect(() => {
    if (tab === 'ai') loadLimits();
  }, [tab, loadLimits]);

  async function saveLimits(e: React.FormEvent) {
    e.preventDefault();
    setLimitsBusy(true); setError(''); setNotice('');
    try {
      const clean = {
        freePerDay: Math.max(0, Math.min(10000, Math.floor(Number(limits.freePerDay) || 0))),
        proPerDay: Math.max(0, Math.min(10000, Math.floor(Number(limits.proPerDay) || 0))),
        adminPerDay: Math.max(0, Math.min(10000, Math.floor(Number(limits.adminPerDay) || 0))),
      };
      const res = await fetch('/api/admin/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'ai.limits', value: clean }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not save AI limits.');
      setLimits(clean);
      setNotice(`AI limits saved. Free: ${clean.freePerDay}/day, Pro: ${clean.proPerDay}/day, Admin: ${clean.adminPerDay === 0 ? 'unlimited' : `${clean.adminPerDay}/day`}.`);
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : 'Could not save AI limits.');
    } finally {
      setLimitsBusy(false);
    }
  }

  async function act(label: string, url: string, method: string, body?: unknown, successMsg?: string) {
    setBusy(label); setError(''); setNotice('');
    try {
      const res = await fetch(url, { method, headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Action failed.');
      if (successMsg) setNotice(successMsg);
      await load(tab, q);
      return json;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed.');
      return null;
    } finally {
      setBusy('');
    }
  }

  return (
    <div>
      <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={cn('inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-all sm:text-sm', tab === t.id ? 'border-brand bg-brand text-white shadow-sm' : 'border-line bg-card text-muted hover:text-ink')}>
              <Icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>

      {error && <Alert tone="error" className="mb-4">{error}</Alert>}
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}

      {loading && !data && (
        <div className="card flex items-center justify-center gap-2 px-6 py-16 text-sm text-muted"><Loader2 size={17} className="animate-spin text-brand" /> Loading…</div>
      )}

      {data && tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Users" value={data.counts.totalUsers} hint={`${data.counts.seekers} seekers · ${data.counts.employers} employers`} icon={Users} />
            <Stat label="Active jobs" value={data.counts.activeJobs.toLocaleString()} hint={`${data.counts.employerJobs} employer-posted · ${data.counts.closedJobs} closed`} icon={BriefcaseBusiness} />
            <Stat label="Applications" value={data.counts.applications} hint={`${data.counts.resumes} resumes stored`} icon={BadgeCheck} />
            <Stat label="Open reports" value={data.counts.openReports} hint={`${data.counts.pendingVerification} employers pending verification`} icon={Flag} />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="card p-5">
              <h2 className="mb-3 font-display text-base font-bold text-ink">Active jobs by source</h2>
              {data.bySource.length === 0 ? <p className="text-sm text-muted">No active jobs yet. Run discovery from the Discovery tab.</p> : (
                <div className="space-y-2.5">
                  {data.bySource.map((s: any) => {
                    const max = Math.max(...data.bySource.map((x: any) => x.count));
                    return <div key={s.source}><div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-ink">{s.source}</span><span className="text-muted">{s.count}</span></div><div className="h-2 overflow-hidden rounded-full bg-soft"><div className="h-full rounded-full bg-brand" style={{ width: `${(s.count / max) * 100}%` }} /></div></div>;
                  })}
                </div>
              )}
              {data.topSkills?.length > 0 && <><h3 className="mb-2 mt-5 text-xs font-bold uppercase tracking-wide text-muted">Most requested skills</h3><div className="flex flex-wrap gap-1.5">{data.topSkills.map((s: any) => <span key={s.skill} className="rounded-md bg-soft px-2 py-0.5 text-[11px] font-medium text-ink">{s.skill} <span className="text-muted">{s.count}</span></span>)}</div></>}
            </section>
            <section className="card p-5">
              <h2 className="mb-3 flex items-center justify-between gap-2 font-display text-base font-bold text-ink">Recent discovery runs <Link href="/admin/updater" className="text-xs font-bold text-brand hover:underline">Updater page →</Link></h2>
              <div className="space-y-2">
                {data.recentRuns.length === 0 && <p className="text-sm text-muted">No discovery runs recorded yet.</p>}
                {data.recentRuns.slice(0, 8).map((r: any) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-xs">
                    <div className="min-w-0"><p className="truncate font-semibold text-ink">{r.source} · {r.trigger}</p><p className="truncate text-muted">{r.inserted} new · {r.updated} updated · {r.skipped} skipped · {timeAgo(r.startedAt)}</p></div>
                    <span className={cn('badge shrink-0', r.status === 'SUCCESS' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : r.status === 'FAILED' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' : 'bg-soft text-muted')}>{r.status}</span>
                  </div>
                ))}
              </div>
            </section>
            <section className="card p-5">
              <h2 className="mb-3 font-display text-base font-bold text-ink">Newest users</h2>
              <div className="divide-y divide-line">{data.recentUsers.map((u: any) => <div key={u.id} className="flex items-center justify-between gap-2 py-2 text-xs"><div className="min-w-0"><p className="truncate font-semibold text-ink">{u.name}</p><p className="truncate text-muted">{u.email}</p></div><span className="badge shrink-0 bg-soft text-muted">{u.role}{u.suspended ? ' · suspended' : ''}</span></div>)}</div>
            </section>
            <section className="card p-5">
              <h2 className="mb-3 font-display text-base font-bold text-ink">Latest audit activity</h2>
              <div className="space-y-2">{data.recentAudit.slice(0, 8).map((a: any) => <div key={a.id} className="text-xs"><span className="font-semibold text-ink">{a.action}</span> <span className="text-muted">by {a.actorEmail || 'system'} · {timeAgo(a.createdAt)}</span></div>)}</div>
            </section>
          </div>
        </div>
      )}

      {data && tab === 'users' && (
        <div>
          <form onSubmit={(e) => { e.preventDefault(); load('users', q); }} className="mb-4 flex max-w-md gap-2"><div className="relative flex-1"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input className="input py-2 pl-9 text-sm" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} /></div><button className="btn btn-secondary">Search</button></form>
          <div className="space-y-3">
            {data.users.length === 0 && <p className="card p-8 text-center text-sm text-muted">No users found.</p>}
            {data.users.map((u: any) => (
              <div key={u.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">{u.name} {u.suspended && <span className="badge ml-1 bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">Suspended</span>}</p>
                  <p className="truncate text-xs text-muted">{u.email} · joined {formatDate(u.createdAt)} · {u.applications} applications · {u.resumes} resumes</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label={`Role for ${u.name}`} className="select w-auto py-1.5 text-xs" value={u.role} disabled={busy !== ''} onChange={(e) => act(`role-${u.id}`, `/api/admin/users/${u.id}`, 'PATCH', { role: e.target.value }, `${u.name} is now ${e.target.value}.`)}><option value="USER">USER</option><option value="EMPLOYER">EMPLOYER</option><option value="ADMIN">ADMIN</option></select>
                  <button type="button" disabled={busy !== ''} onClick={() => act(`plan-${u.id}`, `/api/admin/users/${u.id}`, 'PATCH', { plan: u.plan === 'PRO' ? 'FREE' : 'PRO' }, `Plan updated for ${u.name}.`)} className="btn btn-secondary btn-sm">{u.plan === 'PRO' ? 'Downgrade to Free' : 'Upgrade to Pro'}</button>
                  <button type="button" disabled={busy !== ''} onClick={() => act(`susp-${u.id}`, `/api/admin/users/${u.id}`, 'PATCH', { suspended: !u.suspended }, u.suspended ? `${u.name} was restored.` : `${u.name} was suspended and signed out.`)} className="btn btn-secondary btn-sm">{u.suspended ? 'Restore' : 'Suspend'}</button>
                  <button type="button" disabled={busy !== ''} onClick={() => { if (window.confirm(`Permanently delete ${u.name} (${u.email}) and all their data? This cannot be undone.`)) act(`del-${u.id}`, `/api/admin/users/${u.id}`, 'DELETE', undefined, `${u.name} was deleted.`); }} className="btn btn-ghost btn-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50" aria-label={`Delete ${u.name}`}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {data && tab === 'employers' && (
        <div className="space-y-3">
          {data.employers.length === 0 && <p className="card p-8 text-center text-sm text-muted">No employers yet.</p>}
          {data.employers.map((e: any) => (
            <div key={e.id} className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                {e.logoUrl ? <img src={e.logoUrl} alt="" className="h-10 w-10 rounded-xl border border-line bg-white object-contain p-1" /> : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><Building2 size={17} /></span>}
                <div className="min-w-0"><p className="text-sm font-bold text-ink">{e.name}</p><p className="truncate text-xs text-muted">{e.ownerName} · {e.ownerEmail} · {e.activeJobs} active / {e.jobCount} jobs · {e.industry || 'No industry'}</p>{e.verificationNote && <p className="mt-0.5 truncate text-[11px] text-muted">Note: {e.verificationNote}</p>}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn('badge', VERIFY_TONE[e.verificationStatus] ?? 'bg-soft text-muted')}>{e.verificationStatus}</span>
                {e.verificationStatus !== 'VERIFIED' && <button type="button" disabled={busy !== ''} onClick={() => act(`verify-${e.id}`, `/api/admin/employers/${e.id}`, 'PATCH', { verificationStatus: 'VERIFIED' }, `${e.name} verified. The employer was notified.`)} className="btn btn-primary btn-sm"><BadgeCheck size={14} /> Verify</button>}
                {e.verificationStatus === 'PENDING' && <button type="button" disabled={busy !== ''} onClick={() => act(`reject-${e.id}`, `/api/admin/employers/${e.id}`, 'PATCH', { verificationStatus: 'REJECTED', verificationNote: 'We could not verify your company with the details provided. Update your website and business details, then request verification again.' }, `${e.name} marked as not verified.`)} className="btn btn-secondary btn-sm">Reject</button>}
                {e.verificationStatus === 'VERIFIED' && <button type="button" disabled={busy !== ''} onClick={() => { if (window.confirm(`Revoke verification for ${e.name}?`)) act(`revoke-${e.id}`, `/api/admin/employers/${e.id}`, 'PATCH', { verificationStatus: 'UNVERIFIED', verificationNote: '' }, `Verification revoked for ${e.name}.`); }} className="btn btn-secondary btn-sm">Revoke</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {data && tab === 'jobs' && (
        <div>
          <form onSubmit={(e) => { e.preventDefault(); load('jobs', q); }} className="mb-4 flex flex-wrap gap-2">
            <div className="relative min-w-[200px] flex-1 sm:max-w-sm"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input className="input py-2 pl-9 text-sm" placeholder="Search title, company, location, source" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <select className="select w-auto py-2 text-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Status filter"><option value="">All statuses</option>{['ACTIVE', 'PENDING', 'REMOVED', 'CLOSED'].map((s) => <option key={s} value={s}>{s}</option>)}</select>
            <button className="btn btn-secondary">Search</button>
          </form>
          <p className="mb-3 text-xs text-muted">Showing up to 80 most recently discovered listings.</p>
          <div className="space-y-3">
            {data.jobs.length === 0 && <p className="card p-8 text-center text-sm text-muted">No jobs match.</p>}
            {data.jobs.map((j: any) => (
              <div key={j.id} className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-bold text-ink">{j.title}</p>{j.openReports > 0 && <span className="badge bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"><FileWarning size={11} /> {j.openReports} open report{j.openReports === 1 ? '' : 's'}</span>}</div>
                  <p className="mt-0.5 truncate text-xs text-muted">{j.companyName} · {j.location} · {j.sourceName || j.source} · discovered {timeAgo(j.discoveredAt)}{j.postedAt ? ` · posted ${timeAgo(j.postedAt)}` : ''}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label={`Status for ${j.title}`} className="select w-auto py-1.5 text-xs" value={j.status} disabled={busy !== ''} onChange={(e) => act(`job-${j.id}`, `/api/admin/jobs/${j.id}`, 'PATCH', { status: e.target.value }, `Listing marked ${e.target.value}.`)}>{['ACTIVE', 'PENDING', 'REMOVED', 'CLOSED'].map((s) => <option key={s} value={s}>{s}</option>)}</select>
                  {j.status === 'ACTIVE' && <Link href={`/jobs/${j.id}`} className="btn btn-ghost btn-sm">View</Link>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {data && tab === 'reports' && (
        <div className="space-y-3">
          {data.reports.length === 0 && <p className="card p-8 text-center text-sm text-muted">No listing reports have been submitted.</p>}
          {data.reports.map((r: any) => (
            <div key={r.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><span className={cn('badge', r.status === 'OPEN' ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' : 'bg-soft text-muted')}>{r.status}</span><span className="badge bg-soft text-muted">{r.reason === 'REMOTE_LABEL' ? 'Wrong remote label' : r.reason}</span><span className="text-[11px] text-muted">{formatDateTime(r.createdAt)}</span></div>
                  <p className="mt-2 text-sm font-bold text-ink">{r.jobTitle} <span className="font-normal text-muted">at {r.jobCompany}</span> <span className="font-normal text-muted">· job status {r.jobStatus}</span></p>
                  <p className="mt-1 text-xs text-muted">Reported by {r.reporterName} ({r.reporterEmail})</p>
                  {r.details && <p className="mt-2 rounded-xl bg-soft p-3 text-xs leading-relaxed text-ink">{r.details}</p>}
                  {r.adminNote && <p className="mt-2 text-xs text-muted">Admin note: {r.adminNote}</p>}
                </div>
                {r.status === 'OPEN' && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy !== ''} onClick={() => act(`dismiss-${r.id}`, `/api/admin/reports?id=${r.id}`, 'PATCH', { status: 'DISMISSED', adminNote: 'Reviewed and dismissed.', removeJob: false }, 'Report dismissed.')} className="btn btn-secondary btn-sm">Dismiss</button>
                    <button type="button" disabled={busy !== ''} onClick={() => act(`resolve-${r.id}`, `/api/admin/reports?id=${r.id}`, 'PATCH', { status: 'RESOLVED', adminNote: 'Listing removed by moderation.', removeJob: false }, 'Report resolved.')} className="btn btn-secondary btn-sm">Mark resolved</button>
                    <button type="button" disabled={busy !== ''} onClick={() => { if (window.confirm('Remove this job listing and resolve the report?')) act(`remove-${r.id}`, `/api/admin/reports?id=${r.id}`, 'PATCH', { status: 'RESOLVED', adminNote: 'Listing removed by moderation.', removeJob: true }, 'Report resolved and the listing was removed.'); }} className="btn btn-danger btn-sm"><XCircle size={14} /> Remove listing</button>
                  </div>
                )}
              </div>
              {r.status === 'OPEN' && <p className="mt-2 text-[11px] text-muted">Tip: use “Remove listing” to resolve and take the job down at the same time.</p>}
            </div>
          ))}
        </div>
      )}

      {data && tab === 'discovery' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">Discovery pulls fresh listings from official feeds. Disabled sources are skipped. Each run records a report.</p>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/admin/updater" className="btn btn-secondary"><Activity size={15} /> Updater status</Link>
              <button type="button" disabled={busy !== ''} onClick={async () => { const res = await act('run-all', '/api/admin/discovery', 'POST', { source: 'all' }, 'Discovery run completed.'); if (res?.summary) setNotice(`Discovery finished: ${res.summary.inserted} new, ${res.summary.updated} updated, ${res.summary.skipped} skipped, ${res.summary.closed} closed.`); }} className="btn btn-primary">{busy === 'run-all' ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} Run all sources</button>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {data.adapters.map((a: any) => (
              <div key={a.id} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div><p className="text-sm font-bold text-ink">{a.name}</p><p className="mt-0.5 text-xs leading-relaxed text-muted">{a.description}</p></div>
                  <span className={cn('badge shrink-0', a.configured ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-soft text-muted')}>{a.configured ? 'Ready' : 'Needs API key'}</span>
                </div>
                {!a.configured && a.requiredEnv?.length > 0 && <p className="mt-2 text-[11px] text-muted">Required: {a.requiredEnv.join(', ')}</p>}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted">{a.kind}{a.termsNote ? ` · ${a.termsNote}` : ''}</span>
                  <button type="button" disabled={busy !== '' || !a.configured} onClick={async () => { const res = await act(`run-${a.id}`, '/api/admin/discovery', 'POST', { source: a.id }, `${a.name} run finished.`); if (res?.summary) setNotice(`${a.name}: ${res.summary.inserted} new, ${res.summary.updated} updated, ${res.summary.skipped} skipped.`); }} className="btn btn-secondary btn-sm">{busy === `run-${a.id}` ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} Run now</button>
                </div>
              </div>
            ))}
          </div>
          <section className="card p-5">
            <h2 className="mb-3 font-display text-base font-bold text-ink">Recent runs</h2>
            <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="text-[11px] uppercase tracking-wide text-muted"><tr><th className="pb-2 pr-3">Source</th><th className="pb-2 pr-3">Status</th><th className="pb-2 pr-3">Fetched</th><th className="pb-2 pr-3">New</th><th className="pb-2 pr-3">Updated</th><th className="pb-2 pr-3">Closed</th><th className="pb-2 pr-3">Skipped</th><th className="pb-2">When</th></tr></thead><tbody className="divide-y divide-line">{data.recentRuns.slice(0, 30).map((r: any) => <tr key={r.id}><td className="py-2 pr-3 font-semibold text-ink">{r.source}</td><td className="py-2 pr-3">{r.status}</td><td className="py-2 pr-3">{r.fetched}</td><td className="py-2 pr-3">{r.inserted}</td><td className="py-2 pr-3">{r.updated}</td><td className="py-2 pr-3">{r.closed}</td><td className="py-2 pr-3">{r.skipped}</td><td className="py-2 text-muted">{formatDateTime(r.startedAt)}</td></tr>)}</tbody></table></div>
          </section>
        </div>
      )}

      {data && tab === 'integrations' && (
        <div className="space-y-6">
          <section>
            <h2 className="mb-1 font-display text-base font-bold text-ink">Job sources</h2>
            <p className="mb-3 text-xs text-muted">Turn a source off to skip it during discovery. Nothing is deleted; existing listings stay until they expire or close at the source.</p>
            <div className="grid gap-3 md:grid-cols-2">{data.adapters.map((a: any) => (
              <div key={a.id} className="card flex items-center justify-between gap-3 p-4">
                <div className="min-w-0"><p className="text-sm font-bold text-ink">{a.name} {a.disabled && <span className="badge ml-1 bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">Disabled</span>}</p><p className="mt-0.5 text-xs text-muted">{a.configured ? 'Configured' : 'Add credentials to .env to enable'}{a.requiredEnv?.length ? ` · ${a.requiredEnv.join(', ')}` : ''}</p></div>
                <button type="button" role="switch" aria-checked={!a.disabled} aria-label={`${a.disabled ? 'Enable' : 'Disable'} ${a.name}`} disabled={busy !== '' || !a.configured} onClick={() => act(`toggle-${a.id}`, '/api/admin/integrations', 'POST', { source: a.id, enabled: a.disabled }, `${a.name} ${a.disabled ? 'enabled' : 'disabled'}.`)} className={cn('relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors disabled:opacity-40', !a.disabled && a.configured ? 'bg-brand' : 'bg-line')}><span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform', !a.disabled && a.configured ? 'translate-x-[22px]' : 'translate-x-0.5')} /></button>
              </div>
            ))}</div>
          </section>
          <section>
            <h2 className="mb-1 font-display text-base font-bold text-ink">Platform services</h2>
            <p className="mb-3 text-xs text-muted">Secrets live only in environment variables and are never shown here. Keys marked optional can be added later without changing code.</p>
            <div className="grid gap-3 md:grid-cols-2">{data.services.map((s: any) => (
              <div key={s.id} className="card p-4">
                <div className="flex items-start justify-between gap-2"><p className="text-sm font-bold text-ink">{s.name}</p><span className={cn('badge shrink-0', s.configured ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-soft text-muted')}>{s.configured ? 'Configured' : 'Not configured'}</span></div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">{s.detail}</p>
                {s.requiredEnv?.length > 0 && <p className="mt-2 text-[11px] text-muted">Env: <code className="rounded bg-soft px-1 py-0.5">{s.requiredEnv.join(', ')}</code></p>}
              </div>
            ))}</div>
          </section>
          <Alert tone="info">{data.notes.map((n: string, i: number) => <p key={i} className={i > 0 ? 'mt-1' : ''}>{n}</p>)}</Alert>
        </div>
      )}

      {data && tab === 'ai' && (
        <div className="space-y-5">
          <Alert tone="info">AI is used only when an AI provider is configured. Without a key, JOBVANTA uses its built-in deterministic analysis, which is also recorded below. {data.configured?.configured ? `Active provider: ${data.configured.label}.` : 'No external AI provider is configured right now.'}</Alert>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Requests (30 days)" value={data.totals.requests} />
            <Stat label="Tokens in" value={data.totals.tokensIn} />
            <Stat label="Tokens out" value={data.totals.tokensOut} />
            <Stat label="Failures" value={data.totals.failures} />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="card p-5"><h2 className="mb-3 font-display text-base font-bold text-ink">By provider</h2>{data.byProvider.length === 0 ? <p className="text-sm text-muted">No AI usage recorded in the last 30 days.</p> : data.byProvider.map((p: any) => <div key={p.provider} className="flex items-center justify-between border-b border-line py-2 text-xs last:border-0"><span className="font-semibold text-ink">{p.provider}</span><span className="text-muted">{p.requests} requests · {p.failures} failed · {p.tokens} tokens</span></div>)}</section>
            <section className="card p-5"><h2 className="mb-3 font-display text-base font-bold text-ink">By feature</h2>{data.byOperation.length === 0 ? <p className="text-sm text-muted">No usage yet.</p> : data.byOperation.map((p: any) => <div key={p.operation} className="flex items-center justify-between border-b border-line py-2 text-xs last:border-0"><span className="font-semibold text-ink">{p.operation.replaceAll('_', ' ')}</span><span className="text-muted">{p.requests} requests · avg {p.avgMs} ms</span></div>)}</section>
          </div>
          <section className="card p-5">
            <h2 className="font-display text-base font-bold text-ink">Daily AI limits by plan</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">Cap external AI calls per user each UTC day so spend stays predictable. Use 0 for unlimited. Limits apply only when an external AI provider is configured; the built-in engine is free and never counted.</p>
            <form onSubmit={saveLimits} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
              <div><label htmlFor="ai-limit-free" className="label text-xs">Free plan calls per day</label><input id="ai-limit-free" type="number" min={0} max={10000} step={1} className="input py-2 text-sm" value={limits.freePerDay} onChange={(e) => setLimits((p) => ({ ...p, freePerDay: Number(e.target.value) }))} /></div>
              <div><label htmlFor="ai-limit-pro" className="label text-xs">Pro plan calls per day</label><input id="ai-limit-pro" type="number" min={0} max={10000} step={1} className="input py-2 text-sm" value={limits.proPerDay} onChange={(e) => setLimits((p) => ({ ...p, proPerDay: Number(e.target.value) }))} /></div>
              <div><label htmlFor="ai-limit-admin" className="label text-xs">Admin calls per day</label><input id="ai-limit-admin" type="number" min={0} max={10000} step={1} className="input py-2 text-sm" value={limits.adminPerDay} onChange={(e) => setLimits((p) => ({ ...p, adminPerDay: Number(e.target.value) }))} /></div>
              <button type="submit" disabled={limitsBusy} className="btn btn-primary btn-sm sm:mb-0.5">{limitsBusy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save limits</button>
            </form>
            <p className="mt-2 text-[11px] text-muted">0 = unlimited. Counts reset at 00:00 UTC.</p>
          </section>
          <section className="card p-5"><h2 className="mb-3 font-display text-base font-bold text-ink">Recent requests</h2>
            {data.recent.length === 0 ? <p className="text-sm text-muted">No requests recorded.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="text-[11px] uppercase tracking-wide text-muted"><tr><th className="pb-2 pr-3">When</th><th className="pb-2 pr-3">Feature</th><th className="pb-2 pr-3">Provider</th><th className="pb-2 pr-3">Model</th><th className="pb-2 pr-3">Tokens</th><th className="pb-2 pr-3">Duration</th><th className="pb-2">Result</th></tr></thead><tbody className="divide-y divide-line">{data.recent.slice(0, 40).map((r: any) => <tr key={r.id}><td className="py-2 pr-3 text-muted">{formatDateTime(r.createdAt)}</td><td className="py-2 pr-3 font-semibold text-ink">{r.operation}</td><td className="py-2 pr-3">{r.provider}</td><td className="py-2 pr-3 text-muted">{r.model}</td><td className="py-2 pr-3">{r.tokensIn + r.tokensOut}</td><td className="py-2 pr-3">{r.durationMs} ms</td><td className="py-2">{r.success ? 'OK' : `Failed${r.error ? `: ${r.error.slice(0, 40)}` : ''}`}</td></tr>)}</tbody></table></div>}
          </section>
        </div>
      )}

      {data && tab === 'settings' && (
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-1 flex items-center gap-2 font-display text-base font-bold text-ink"><Download size={16} className="text-brand" /> Data exports</h2>
            <p className="mb-3 text-xs leading-relaxed text-muted">Download up to 5,000 of the newest records as a CSV file. Files are generated on request and are not stored on the server.</p>
            <div className="flex flex-wrap gap-2">
              <a href="/api/admin/export?type=audit" download className="btn btn-secondary btn-sm"><Download size={14} /> Audit log CSV</a>
              <a href="/api/admin/export?type=discovery" download className="btn btn-secondary btn-sm"><Download size={14} /> Discovery runs CSV</a>
              <a href="/api/admin/export?type=ai-usage" download className="btn btn-secondary btn-sm"><Download size={14} /> AI usage CSV</a>
            </div>
          </section>
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <section className="space-y-3">
            <h2 className="font-display text-base font-bold text-ink">Stored settings ({data.settings.length})</h2>
            {data.settings.length === 0 && <p className="card p-6 text-sm text-muted">No platform settings have been saved yet. Add one on the right — for example <code className="rounded bg-soft px-1">site.announcement</code> with {'{"text": "Welcome!"}'}.</p>}
            {data.settings.map((s: any) => (
              <div key={s.key} className="card p-4">
                <div className="flex items-start justify-between gap-3"><p className="font-mono text-xs font-bold text-ink">{s.key}</p><button type="button" onClick={() => { setSettingKey(s.key); setSettingValue(JSON.stringify(s.value, null, 2)); }} className="cursor-pointer text-xs font-bold text-brand hover:underline">Edit</button></div>
                <pre className="mt-2 overflow-x-auto rounded-lg bg-soft p-2.5 text-[11px] text-muted">{JSON.stringify(s.value, null, 2)}</pre>
                <p className="mt-1.5 text-[11px] text-muted">Updated {timeAgo(s.updatedAt)}</p>
              </div>
            ))}
          </section>
          <section className="card h-fit p-5">
            <h2 className="font-display text-base font-bold text-ink">Add or update a setting</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">Keys must be lowercase. Use dot names such as <code className="rounded bg-soft px-1">discovery.note</code>. Values must be a JSON object. Keys starting with auth. or security. are reserved.</p>
            <form className="mt-4 space-y-3" onSubmit={async (e) => { e.preventDefault(); let parsed: any; try { parsed = JSON.parse(settingValue); } catch { setError('Value must be valid JSON.'); return; } if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) { setError('Value must be a JSON object, e.g. {"text":"hello"}.'); return; } await act('setting', '/api/admin/settings', 'PATCH', { key: settingKey.trim(), value: parsed }, `Setting "${settingKey.trim()}" saved.`); }}>
              <div><label htmlFor="as-key" className="label text-xs">Key</label><input id="as-key" className="input py-2 font-mono text-xs" placeholder="site.announcement" value={settingKey} onChange={(e) => setSettingKey(e.target.value)} required /></div>
              <div><label htmlFor="as-val" className="label text-xs">Value (JSON object)</label><textarea id="as-val" className="textarea min-h-[130px] font-mono text-xs" value={settingValue} onChange={(e) => setSettingValue(e.target.value)} spellCheck={false} /></div>
              <button type="submit" disabled={busy !== ''} className="btn btn-primary btn-sm w-full">{busy === 'setting' ? <Loader2 size={14} className="animate-spin" /> : null} Save setting</button>
            </form>
          </section>
          </div>
        </div>
      )}

      {data && tab === 'health' && (
        <div className="space-y-5">
          <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
            <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300"><Activity size={21} /></span><div><p className="font-display text-base font-bold text-ink">System {data.status}</p><p className="text-xs text-muted">Checked {formatDateTime(data.checkedAt)}</p></div></div>
            <button type="button" onClick={() => load('health')} className="btn btn-secondary btn-sm"><RefreshCw size={13} /> Re-check</button>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <div className="card p-5"><p className="mb-3 flex items-center gap-2 text-sm font-bold text-ink"><Database size={15} className="text-brand" /> Database</p><dl className="space-y-2 text-xs"><div className="flex justify-between gap-3"><dt className="text-muted">Engine</dt><dd className="font-semibold text-ink">{data.database.engine}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Connected</dt><dd className="font-semibold text-emerald-600">{String(data.database.connected)}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Ping</dt><dd className="font-semibold text-ink">{data.database.latencyMs} ms</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Active jobs</dt><dd className="font-semibold text-ink">{data.database.activeJobs}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Users / resumes</dt><dd className="font-semibold text-ink">{data.database.users} / {data.database.resumes}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Applications</dt><dd className="font-semibold text-ink">{data.database.applications}</dd></div></dl></div>
            <div className="card p-5"><p className="mb-3 flex items-center gap-2 text-sm font-bold text-ink"><RefreshCw size={15} className="text-brand" /> Discovery worker</p><dl className="space-y-2 text-xs"><div className="flex justify-between gap-3"><dt className="text-muted">Last run</dt><dd className="font-semibold text-ink">{data.workers.lastRun ? `${data.workers.lastRun.source} · ${data.workers.lastRun.status}` : 'None yet'}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Last run time</dt><dd className="font-semibold text-ink">{data.workers.lastRun ? formatDateTime(data.workers.lastRun.startedAt) : '—'}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Last success</dt><dd className="font-semibold text-ink">{data.workers.lastSuccessAt ? formatDateTime(data.workers.lastSuccessAt) : '—'}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Failed / skipped (24h)</dt><dd className="font-semibold text-ink">{data.workers.failedOrSkippedLast24h}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Cron secret set</dt><dd className="font-semibold text-ink">{String(data.workers.cronConfigured)}</dd></div></dl><p className="mt-3 text-[11px] leading-relaxed text-muted">Schedule <code className="rounded bg-soft px-1">/api/cron/discover</code> and <code className="rounded bg-soft px-1">/api/cron/reminders</code> with <code className="rounded bg-soft px-1">Authorization: Bearer $CRON_SECRET</code>, or run <code className="rounded bg-soft px-1">npm run worker</code>.</p></div>
            <div className="card p-5"><p className="mb-3 flex items-center gap-2 text-sm font-bold text-ink"><ShieldCheck size={15} className="text-brand" /> Integrations & runtime</p><dl className="space-y-2 text-xs"><div className="flex justify-between gap-3"><dt className="text-muted">AI provider</dt><dd className="font-semibold text-ink">{data.integrations.aiConfigured ? 'Configured' : 'Built-in only'}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Email (Resend)</dt><dd className="font-semibold text-ink">{data.integrations.emailConfigured ? 'Configured' : 'Not configured'}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Push (VAPID)</dt><dd className="font-semibold text-ink">{data.integrations.pushConfigured ? 'Configured' : 'Not configured'}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Shared cache</dt><dd className="font-semibold text-ink">{data.integrations.sharedCacheConfigured ? 'Upstash Redis' : 'In-process'}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Uptime</dt><dd className="font-semibold text-ink">{Math.floor(data.runtime.uptimeSec / 60)} min</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Memory</dt><dd className="font-semibold text-ink">{data.runtime.memoryUsedMb} MB</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Node</dt><dd className="font-semibold text-ink">{data.runtime.node}</dd></div></dl></div>
          </div>
        </div>
      )}

      {data && tab === 'audit' && (
        <div>
          <form onSubmit={(e) => { e.preventDefault(); load('audit', q); }} className="mb-4 flex max-w-md gap-2"><div className="relative flex-1"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input className="input py-2 pl-9 text-sm" placeholder="Search action, actor, or target" value={q} onChange={(e) => setQ(e.target.value)} /></div><button className="btn btn-secondary">Search</button></form>
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-xs"><thead className="border-b border-line text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Target</th><th className="px-4 py-3">IP</th></tr></thead><tbody className="divide-y divide-line">{data.logs.map((l: any) => <tr key={l.id}><td className="whitespace-nowrap px-4 py-2.5 text-muted">{formatDateTime(l.createdAt)}</td><td className="px-4 py-2.5 font-semibold text-ink">{l.action}</td><td className="px-4 py-2.5 text-muted">{l.actorEmail || 'system'}</td><td className="px-4 py-2.5 text-muted">{l.targetType}{l.targetId ? ` · ${String(l.targetId).slice(0, 8)}` : ''}</td><td className="px-4 py-2.5 text-muted">{l.ip || '—'}</td></tr>)}</tbody></table>
            {data.logs.length === 0 && <p className="p-8 text-center text-sm text-muted">No audit entries found.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
