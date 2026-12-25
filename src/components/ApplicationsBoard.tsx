'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle, Building2, CalendarClock, Check, ChevronRight, ClipboardList, Clock, Download, ExternalLink, Loader2, Mail, MapPin, Plus, Search, Trash2, X,
} from 'lucide-react';
import { APPLICATION_STATUSES, APPLICATION_STATUS_LABELS, type ApplicationStatus } from '@/lib/types';
import { EMPLOYMENT_TYPE_LABELS, WORKPLACE_LABELS, cn, formatDate, formatDateTime, formatSalary, relativeDeadlineLabel, timeAgo, toDateTimeInput } from '@/lib/utils';
import { Alert, CompanyAvatar, EmptyState } from './ui';

interface AppJob {
  id: string;
  title: string;
  companyName: string;
  location: string;
  workplaceType: string;
  employmentType: string;
  source: string;
  sourceName: string;
  sourceUrl: string;
  applicationUrl: string;
  status: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  salaryRaw: string | null;
  companyLogo: string | null;
  employerId: string | null;
}

export interface AppItem {
  id: string;
  jobId: string;
  status: ApplicationStatus;
  source: string;
  notes: string | null;
  interviewAt: string | null;
  reminderAt: string | null;
  recruiterName: string | null;
  recruiterEmail: string | null;
  coverLetter: string | null;
  tailoredResume: string | null;
  resumeId: string | null;
  appliedAt: string | null;
  createdAt: string;
  updatedAt: string;
  job: AppJob | null;
}

interface ResumeOption { id: string; title: string; isPrimary: boolean }

interface InterviewSlot {
  id: string;
  startAt: string;
  durationMinutes: number;
  mode: string;
  location: string;
  note: string;
  status: string;
}

const SLOT_MODE_LABELS: Record<string, string> = { VIDEO: 'Video call', PHONE: 'Phone call', ONSITE: 'On-site', OTHER: 'Other' };
const SLOT_STATUS_LABELS: Record<string, string> = { PROPOSED: 'Proposed', CONFIRMED: 'Confirmed', DECLINED: 'Declined', CANCELLED: 'Withdrawn' };
const SLOT_STATUS_TONE: Record<string, string> = {
  PROPOSED: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  CONFIRMED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  DECLINED: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  CANCELLED: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

const COLUMN_TONE: Record<ApplicationStatus, string> = {
  SAVED: 'bg-slate-400',
  PLANNING: 'bg-amber-400',
  APPLIED: 'bg-blue-500',
  INTERVIEW_SCHEDULED: 'bg-violet-500',
  INTERVIEW_COMPLETED: 'bg-indigo-500',
  OFFER: 'bg-emerald-500',
  REJECTED: 'bg-rose-400',
  HIRED: 'bg-teal-500',
};

export function ApplicationsBoard() {
  const searchParams = useSearchParams();
  const initialOpen = searchParams.get('open');
  const [apps, setApps] = useState<AppItem[]>([]);
  const [resumes, setResumes] = useState<ResumeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ApplicationStatus>('ALL');
  const [openId, setOpenId] = useState<string | null>(initialOpen);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [slots, setSlots] = useState<InterviewSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState('');
  const [slotsMsg, setSlotsMsg] = useState('');
  const [respondingSlot, setRespondingSlot] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [appsRes, resumeRes] = await Promise.all([fetch('/api/applications', { cache: 'no-store' }), fetch('/api/resumes', { cache: 'no-store' })]);
      const appsData = await appsRes.json().catch(() => ({}));
      const resumeData = await resumeRes.json().catch(() => ({}));
      if (!appsRes.ok) throw new Error(appsData?.error || 'Could not load your applications.');
      setApps(appsData.applications ?? []);
      setResumes((resumeData.resumes ?? []).map((r: { id: string; title: string; isPrimary: boolean }) => ({ id: r.id, title: r.title, isPrimary: r.isPrimary })));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your applications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openApp = useMemo(() => apps.find((a) => a.id === openId) ?? null, [apps, openId]);

  function openEditor(app: AppItem) {
    setOpenId(app.id);
    setFormError('');
    setSavedMsg('');
    setForm({
      status: app.status,
      notes: app.notes ?? '',
      interviewAt: toDateTimeInput(app.interviewAt),
      reminderAt: toDateTimeInput(app.reminderAt),
      recruiterName: app.recruiterName ?? '',
      recruiterEmail: app.recruiterEmail ?? '',
      resumeId: app.resumeId ?? '',
      coverLetter: app.coverLetter ?? '',
      tailoredResume: app.tailoredResume ?? '',
    });
  }

  // If the page was opened with ?open=id before data loaded, initialise the form once.
  useEffect(() => {
    if (openId && openApp && !form.status) openEditor(openApp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, openApp]);

  const openEmployerId = openApp?.job?.employerId ?? null;

  useEffect(() => {
    setSlotsError('');
    setSlotsMsg('');
    setSlots([]);
    if (!openId || !openEmployerId) {
      setSlotsLoading(false);
      return;
    }
    let cancelled = false;
    setSlotsLoading(true);
    (async () => {
      try {
        const res = await fetch(`/api/applications/${openId}/interview-slots`, { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || 'Could not load interview times.');
        if (!cancelled) setSlots(data.slots ?? []);
      } catch (e) {
        if (!cancelled) setSlotsError(e instanceof Error ? e.message : 'Could not load interview times.');
      } finally {
        if (!cancelled) setSlotsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [openId, openEmployerId]);

  async function respondToSlot(slotId: string, action: 'ACCEPT' | 'DECLINE') {
    if (!openApp) return;
    setRespondingSlot(slotId);
    setSlotsError('');
    setSlotsMsg('');
    try {
      const res = await fetch(`/api/applications/${openApp.id}/interview-slots/${slotId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not update this interview time.');
      if (Array.isArray(data.slots)) setSlots(data.slots);
      if (data.application) {
        setApps((prev) =>
          prev.map((a) =>
            a.id === openApp.id
              ? {
                  ...a,
                  status: data.application.status ?? a.status,
                  interviewAt: data.application.interviewAt ?? a.interviewAt,
                  updatedAt: data.application.updatedAt ?? a.updatedAt,
                }
              : a,
          ),
        );
        setForm((f) => ({
          ...f,
          status: data.application.status ?? f.status,
          interviewAt: data.application.interviewAt ? toDateTimeInput(data.application.interviewAt) : f.interviewAt,
        }));
      }
      setSlotsMsg(action === 'ACCEPT' ? 'Interview confirmed. Your tracker now shows the scheduled time.' : 'Time declined. The employer can propose another time.');
    } catch (e) {
      setSlotsError(e instanceof Error ? e.message : 'Could not update this interview time.');
    } finally {
      setRespondingSlot(null);
    }
  }

  function closeEditor() {
    setOpenId(null);
    setForm({});
    setFormError('');
    setSavedMsg('');
    setSlots([]);
    setSlotsError('');
    setSlotsMsg('');
    try {
      window.history.replaceState(null, '', '/applications');
    } catch { /* ignore */ }
  }

  async function save() {
    if (!openApp) return;
    setSaving(true);
    setFormError('');
    setSavedMsg('');
    try {
      const res = await fetch(`/api/applications/${openApp.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: form.status,
          notes: form.notes ?? '',
          interviewAt: form.interviewAt ? new Date(form.interviewAt).toISOString() : null,
          reminderAt: form.reminderAt ? new Date(form.reminderAt).toISOString() : null,
          recruiterName: form.recruiterName ?? '',
          recruiterEmail: form.recruiterEmail ?? '',
          resumeId: form.resumeId || null,
          coverLetter: form.coverLetter ?? '',
          tailoredResume: form.tailoredResume ?? '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not save changes.');
      setApps((prev) => prev.map((a) => (a.id === openApp.id ? { ...a, ...data.application } : a)));
      setSavedMsg('Changes saved.');
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!openApp) return;
    if (!window.confirm(`Remove "${openApp.job?.title ?? 'this application'}" from your tracker? This also removes the saved job.`)) return;
    setDeleting(true);
    setFormError('');
    try {
      const res = await fetch(`/api/applications/${openApp.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not delete this application.');
      setApps((prev) => prev.filter((a) => a.id !== openApp.id));
      closeEditor();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not delete this application.');
    } finally {
      setDeleting(false);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((a) => {
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (!q) return true;
      return `${a.job?.title ?? ''} ${a.job?.companyName ?? ''} ${a.notes ?? ''}`.toLowerCase().includes(q);
    });
  }, [apps, query, statusFilter]);

  const stats = useMemo(() => ({
    total: apps.length,
    active: apps.filter((a) => ['PLANNING', 'APPLIED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED'].includes(a.status)).length,
    interviews: apps.filter((a) => ['INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED'].includes(a.status)).length,
    offers: apps.filter((a) => ['OFFER', 'HIRED'].includes(a.status)).length,
  }), [apps]);

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl border border-line bg-card" />)}
      </div>
    );
  }

  return (
    <div>
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Tracked jobs', value: stats.total, hint: 'Saved and applied' },
          { label: 'In progress', value: stats.active, hint: 'Planning through interviews' },
          { label: 'Interviews', value: stats.interviews, hint: 'Scheduled or completed' },
          { label: 'Offers', value: stats.offers, hint: 'Offers and hires' },
        ].map((s) => (
          <div key={s.label} className="stat-card">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted sm:text-xs">{s.label}</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-ink">{s.value}</p>
            <p className="mt-0.5 hidden text-[11px] text-muted sm:block">{s.hint}</p>
          </div>
        ))}
      </div>

      {apps.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Your application tracker is empty"
          description="Save a job or mark one as applied, and it will show up here. Track interviews, offers, notes, and follow-up reminders in one place."
          action={<Link href="/jobs" className="btn btn-primary"><Plus size={16} /> Discover jobs</Link>}
        />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input className="input py-2 pl-9 text-sm" placeholder="Search title, company, notes" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search tracked applications" />
            </div>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              <button type="button" onClick={() => setStatusFilter('ALL')} className={cn('chip shrink-0', statusFilter === 'ALL' && 'chip-active')}>All ({apps.length})</button>
              {APPLICATION_STATUSES.filter((s) => apps.some((a) => a.status === s)).map((s) => (
                <button key={s} type="button" onClick={() => setStatusFilter(s)} className={cn('chip shrink-0', statusFilter === s && 'chip-active')}>
                  {APPLICATION_STATUS_LABELS[s]} ({apps.filter((a) => a.status === s).length})
                </button>
              ))}
            </div>
          </div>

          <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
            {APPLICATION_STATUSES.filter((s) => statusFilter === 'ALL' || statusFilter === s).map((status) => {
              const col = filtered.filter((a) => a.status === status);
              return (
                <section key={status} className="w-[272px] shrink-0 snap-start sm:w-[290px]" aria-label={APPLICATION_STATUS_LABELS[status]}>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className={cn('h-2 w-2 rounded-full', COLUMN_TONE[status])} />
                      <h2 className="text-sm font-bold text-ink">{APPLICATION_STATUS_LABELS[status]}</h2>
                    </div>
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-soft px-1.5 text-[11px] font-bold text-muted">{col.length}</span>
                  </div>
                  <div className="min-h-[80px] space-y-3 rounded-2xl border border-line bg-soft/40 p-2.5">
                    {col.length === 0 && <p className="px-2 py-5 text-center text-xs text-muted">No applications here</p>}
                    {col.map((app) => {
                      const job = app.job;
                      return (
                        <div key={app.id} className="group rounded-xl border border-line bg-card p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-soft">
                          <button type="button" onClick={() => openEditor(app)} className="block w-full cursor-pointer text-left">
                            <div className="flex items-start gap-2.5">
                              <CompanyAvatar name={job?.companyName ?? 'Job'} logoUrl={job?.companyLogo} size="sm" />
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-bold leading-snug text-ink group-hover:text-brand line-clamp-2">{job?.title ?? 'Listing removed'}</p>
                                <p className="mt-0.5 truncate text-xs text-muted">{job?.companyName ?? 'Unavailable'}</p>
                              </div>
                              <ChevronRight size={14} className="mt-1 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
                            </div>
                            <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
                              {job?.location && <span className="inline-flex items-center gap-1"><MapPin size={11} />{job.location}</span>}
                              {job && <span>{WORKPLACE_LABELS[job.workplaceType] ?? job.workplaceType}</span>}
                            </div>
                            {(job?.salaryMin || job?.salaryMax || job?.salaryRaw) && (
                              <p className="mt-1.5 text-xs font-semibold text-ink">{formatSalary(job)}</p>
                            )}
                            {app.interviewAt && (
                              <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                                <CalendarClock size={11} /> Interview {formatDate(app.interviewAt, { month: 'short', day: 'numeric' })}
                              </p>
                            )}
                            {app.reminderAt && (
                              <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                <Clock size={11} /> {relativeDeadlineLabel(app.reminderAt)}
                              </p>
                            )}
                            <p className="mt-2.5 text-[10px] text-muted">Updated {timeAgo(app.updatedAt)}</p>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
          {filtered.length === 0 && <p className="mt-2 text-center text-sm text-muted">No tracked applications match your search.</p>}
        </>
      )}

      {/* Editor modal */}
      {openApp && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Application details">
          <div className="modal-panel max-w-3xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <CompanyAvatar name={openApp.job?.companyName ?? 'Job'} logoUrl={openApp.job?.companyLogo} />
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-extrabold leading-tight tracking-tight text-ink">{openApp.job?.title ?? 'Listing removed'}</h2>
                  <p className="mt-0.5 text-sm text-muted">{openApp.job?.companyName ?? 'Unavailable'}{openApp.job?.location ? ` · ${openApp.job.location}` : ''}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {openApp.job?.id && <Link href={`/jobs/${openApp.job.id}`} className="btn btn-soft btn-sm">View job</Link>}
                    {openApp.job?.employerId && openApp.job.status === 'ACTIVE' && <Link href={`/jobs/${openApp.job.id}`} className="btn btn-secondary btn-sm">Message employer</Link>}
                    {openApp.job && !openApp.job.employerId && openApp.job.applicationUrl && (
                      <a href={openApp.job.applicationUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-secondary btn-sm">Original listing <ExternalLink size={12} /></a>
                    )}
                  </div>
                </div>
              </div>
              <button type="button" onClick={closeEditor} className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:bg-soft" aria-label="Close"><X size={18} /></button>
            </div>

            {formError && <Alert tone="error" className="mb-4">{formError}</Alert>}
            {savedMsg && <Alert tone="success" className="mb-4">{savedMsg}</Alert>}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="app-status" className="label">Status</label>
                <select id="app-status" className="select" value={form.status ?? ''} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                  {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{APPLICATION_STATUS_LABELS[s]}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="app-resume" className="label">Resume used</label>
                <select id="app-resume" className="select" value={form.resumeId ?? ''} onChange={(e) => setForm((f) => ({ ...f, resumeId: e.target.value }))}>
                  <option value="">Not specified</option>
                  {resumes.map((r) => <option key={r.id} value={r.id}>{r.title}{r.isPrimary ? ' (primary)' : ''}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="app-interview" className="label">Interview date & time</label>
                <input id="app-interview" type="datetime-local" className="input" value={form.interviewAt ?? ''} onChange={(e) => setForm((f) => ({ ...f, interviewAt: e.target.value }))} />
              </div>
              <div>
                <label htmlFor="app-reminder" className="label">Follow-up reminder</label>
                <input id="app-reminder" type="datetime-local" className="input" value={form.reminderAt ?? ''} onChange={(e) => setForm((f) => ({ ...f, reminderAt: e.target.value }))} />
                <p className="hint">JOBVANTA notifies you in-app when this reminder is due.</p>
              </div>
              <div>
                <label htmlFor="app-recruiter" className="label">Recruiter name</label>
                <input id="app-recruiter" className="input" maxLength={160} placeholder="e.g. Alex Morgan" value={form.recruiterName ?? ''} onChange={(e) => setForm((f) => ({ ...f, recruiterName: e.target.value }))} />
              </div>
              <div>
                <label htmlFor="app-recruiter-email" className="label">Recruiter email</label>
                <div className="flex gap-2">
                  <input id="app-recruiter-email" type="email" className="input" maxLength={254} placeholder="recruiter@company.com" value={form.recruiterEmail ?? ''} onChange={(e) => setForm((f) => ({ ...f, recruiterEmail: e.target.value }))} />
                  {form.recruiterEmail && <a href={`mailto:${form.recruiterEmail}`} className="btn btn-secondary shrink-0 px-3" title="Open email app" aria-label="Open email app"><Mail size={15} /></a>}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="app-notes" className="label">Notes</label>
                <textarea id="app-notes" className="textarea" maxLength={8000} placeholder="Contacts, interview notes, follow-up dates, questions to ask…" value={form.notes ?? ''} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
              </div>
              <details className="rounded-xl border border-line bg-soft/40 px-4 py-3 sm:col-span-2">
                <summary className="cursor-pointer text-sm font-semibold text-ink">Cover letter saved with this application</summary>
                <textarea className="textarea mt-3 min-h-[150px] bg-card" maxLength={20000} placeholder="Paste or write the cover letter you used. AI-generated letters can be saved here from the job page." value={form.coverLetter ?? ''} onChange={(e) => setForm((f) => ({ ...f, coverLetter: e.target.value }))} />
              </details>
              <details className="rounded-xl border border-line bg-soft/40 px-4 py-3 sm:col-span-2">
                <summary className="cursor-pointer text-sm font-semibold text-ink">Tailored resume saved with this application</summary>
                <textarea className="textarea mt-3 min-h-[150px] bg-card" maxLength={30000} placeholder="A role-focused version of your resume." value={form.tailoredResume ?? ''} onChange={(e) => setForm((f) => ({ ...f, tailoredResume: e.target.value }))} />
              </details>
            </div>

            {openApp.job?.employerId && (
              <section className="mt-5 rounded-2xl border border-line bg-soft/40 p-4">
                <div className="mb-3 flex items-start gap-2">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand"><CalendarClock size={16} /></span>
                  <div>
                    <h3 className="font-display text-sm font-bold text-ink">Interview scheduling</h3>
                    <p className="text-[11px] leading-relaxed text-muted">Accept a time the employer proposed to confirm it in your tracker, or decline it and wait for another time.</p>
                  </div>
                </div>
                {slotsError && <Alert tone="error" className="mb-3">{slotsError}</Alert>}
                {slotsMsg && <Alert tone="success" className="mb-3">{slotsMsg}</Alert>}
                {slotsLoading ? (
                  <p className="flex items-center gap-2 text-xs text-muted"><Loader2 size={13} className="animate-spin" /> Loading interview times…</p>
                ) : slots.length === 0 ? (
                  <p className="text-xs leading-relaxed text-muted">No interview times yet. When the employer proposes times, they show up here.</p>
                ) : (
                  <div className="grid gap-2">
                    {slots.map((slot) => {
                      const isProposed = slot.status === 'PROPOSED';
                      const isConfirmed = slot.status === 'CONFIRMED';
                      const past = new Date(slot.startAt).getTime() <= Date.now();
                      return (
                        <div key={slot.id} className={cn('rounded-xl border bg-card p-3', isConfirmed ? 'border-emerald-300 dark:border-emerald-800' : 'border-line')}>
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-ink">{formatDateTime(slot.startAt)}</p>
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                                <span className="inline-flex items-center gap-1"><Clock size={11} />{slot.durationMinutes} min</span>
                                <span>{SLOT_MODE_LABELS[slot.mode] ?? slot.mode}</span>
                                {slot.location && (
                                  <span className="inline-flex min-w-0 items-center gap-1"><MapPin size={11} className="shrink-0" />{/^https?:\/\//i.test(slot.location) ? <a href={slot.location} target="_blank" rel="noopener noreferrer" className="break-all text-brand hover:underline">{slot.location}</a> : <span className="break-words">{slot.location}</span>}</span>
                                )}
                              </p>
                              {slot.note && <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-muted">{slot.note}</p>}
                            </div>
                            <span className={cn('badge shrink-0', SLOT_STATUS_TONE[slot.status] ?? 'bg-soft text-muted')}>{SLOT_STATUS_LABELS[slot.status] ?? slot.status}</span>
                          </div>
                          {isProposed && (
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <button type="button" onClick={() => respondToSlot(slot.id, 'ACCEPT')} disabled={respondingSlot !== null || past} className="btn btn-primary btn-sm">
                                {respondingSlot === slot.id ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Accept time
                              </button>
                              <button type="button" onClick={() => respondToSlot(slot.id, 'DECLINE')} disabled={respondingSlot !== null || past} className="btn btn-secondary btn-sm">
                                <X size={13} /> Decline
                              </button>
                              {past && <span className="text-[11px] text-muted">This time has passed. Ask the employer for a new time.</span>}
                            </div>
                          )}
                          {isConfirmed && (
                            <div className="mt-3">
                              <a href={`/api/applications/${openApp.id}/interview.ics?slotId=${slot.id}`} className="btn btn-secondary btn-sm"><Download size={13} /> Add to calendar (.ics)</a>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {openApp.job && !openApp.job.employerId && (
              <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted"><AlertCircle size={13} className="mt-0.5 shrink-0" /> This job lives on an external site. Changing the status here only updates your personal tracker; it does not contact the employer.</p>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
              <button type="button" onClick={remove} disabled={deleting} className="btn btn-ghost btn-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50">
                {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Delete
              </button>
              <div className="flex gap-2">
                <button type="button" onClick={closeEditor} className="btn btn-secondary">Close</button>
                <button type="button" onClick={save} disabled={saving} className="btn btn-primary">{saving ? <Loader2 size={15} className="animate-spin" /> : null} Save changes</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
