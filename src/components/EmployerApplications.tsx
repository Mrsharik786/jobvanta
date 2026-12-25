'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BriefcaseBusiness, CalendarClock, ChevronRight, Loader2, Mail, MessageSquare, Save, Search, Send, Users, X } from 'lucide-react';
import { Alert, CompanyAvatar, EmptyState, MatchRing } from './ui';
import { ShortlistButton } from './ShortlistButton';
import { ScorecardPanel } from './ScorecardPanel';
import { InterviewScheduler } from './InterviewScheduler';
import { CandidateCompare } from './CandidateCompare';
import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from '@/lib/types';
import { cn, formatDate, formatDateTime, timeAgo } from '@/lib/utils';

interface Candidate {
  id: string; name: string; email: string; headline: string; location: string; yearsExperience: number; highestEducation: string;
  skills: string[]; technicalSkills: string[]; professionalSkills: string[]; transferableSkills: string[]; certifications: string[];
  languages: string[]; summary: string; careerPaths: Array<{ title: string; reason: string }>;
  experience: Array<{ title: string; company: string; location?: string; startDate?: string; endDate?: string; current?: boolean; description?: string }>;
  education: Array<{ degree: string; field?: string; institution: string; year?: string }>;
}

interface EmpApp {
  id: string; status: ApplicationStatus; source: string; coverLetter: string | null; employerNotes: string | null; shortlisted?: boolean; scorecards?: { count: number; averageRating: number | null; recommendations: string[] }; appliedAt: string | null; interviewAt: string | null; createdAt: string; updatedAt: string;
  job: { id: string; title: string; location: string; employmentType: string; status: string };
  candidate: Candidate;
  resume: { id: string; name: string; parsedData: unknown; atsScore: number; source: string; hasFile: boolean } | null;
}

const STATUS_OPTIONS: ApplicationStatus[] = ['APPLIED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFER', 'REJECTED', 'HIRED'];
const STATUS_TONE: Record<string, string> = {
  APPLIED: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  INTERVIEW_SCHEDULED: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
  INTERVIEW_COMPLETED: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  OFFER: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  REJECTED: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  HIRED: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
};

export function EmployerApplications() {
  const sp = useSearchParams();
  const [apps, setApps] = useState<EmpApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [jobFilter, setJobFilter] = useState(sp.get('job') ?? 'ALL');
  const [openId, setOpenId] = useState<string | null>(sp.get('open'));
  const [status, setStatus] = useState<ApplicationStatus>('APPLIED');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [modalMsg, setModalMsg] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [messaging, setMessaging] = useState(false);
  const [shortlistOnly, setShortlistOnly] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/employer/applications', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not load applicants.');
      setApps(data.applications ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load applicants.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openApp = useMemo(() => apps.find((a) => a.id === openId) ?? null, [apps, openId]);

  function openEditor(app: EmpApp) {
    setOpenId(app.id);
    setStatus(app.status);
    setNotes(app.employerNotes ?? '');
    setSubject(`Your application for ${app.job.title}`);
    setBody('');
    setModalError('');
    setModalMsg('');
  }

  useEffect(() => {
    if (openId && openApp && !subject) openEditor(openApp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, openApp]);

  function close() {
    setOpenId(null);
    setSubject('');
    setModalError('');
    setModalMsg('');
    try { window.history.replaceState(null, '', '/employer/applications'); } catch { /* ignore */ }
  }

  async function save() {
    if (!openApp) return;
    setSaving(true); setModalError(''); setModalMsg('');
    try {
      const res = await fetch(`/api/employer/applications?id=${openApp.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, notes }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not update this application.');
      setApps((prev) => prev.map((a) => (a.id === openApp.id ? { ...a, status: data.application.status, employerNotes: data.application.employerNotes } : a)));
      setModalMsg('Application updated. The candidate is notified when the status changes.');
    } catch (e) { setModalError(e instanceof Error ? e.message : 'Could not update this application.'); }
    finally { setSaving(false); }
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!openApp) return;
    setMessaging(true); setModalError(''); setModalMsg('');
    try {
      const res = await fetch('/api/employer/candidates/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ candidateUserId: openApp.candidate.id, applicationId: openApp.id, subject, body }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not send your message.');
      setModalMsg('Message sent to the candidate through JOBVANTA.');
      setBody('');
    } catch (err) { setModalError(err instanceof Error ? err.message : 'Could not send your message.'); }
    finally { setMessaging(false); }
  }

  const jobsList = useMemo(() => Array.from(new Map(apps.map((a) => [a.job.id, a.job.title])).entries()), [apps]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((a) => {
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (jobFilter !== 'ALL' && a.job.id !== jobFilter) return false;
      if (shortlistOnly && !a.shortlisted) return false;
      return !q || `${a.candidate.name} ${a.candidate.email} ${a.job.title} ${a.candidate.skills.join(' ')}`.toLowerCase().includes(q);
    });
  }, [apps, query, statusFilter, jobFilter, shortlistOnly]);

  if (loading) return <div className="grid gap-3">{[1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl border border-line bg-card" />)}</div>;

  return (
    <div>
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total applicants', value: apps.length },
          { label: 'New', value: apps.filter((a) => a.status === 'APPLIED').length },
          { label: 'Interviews & offers', value: apps.filter((a) => ['INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFER'].includes(a.status)).length },
          { label: 'Hired', value: apps.filter((a) => a.status === 'HIRED').length },
        ].map((s) => <div key={s.label} className="stat-card"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted sm:text-xs">{s.label}</p><p className="mt-1 font-display text-2xl font-extrabold text-ink">{s.value}</p></div>)}
      </div>

      {apps.length === 0 ? (
        <EmptyState icon={Users} title="No applicants yet" description="Applications to your JOBVANTA-hosted jobs appear here. Share your listings or post a role to start receiving candidates." action={<Link href="/employer/jobs/new" className="btn btn-primary">Post a job</Link>} />
      ) : (
        <>
          <div className="card mb-4 grid gap-3 p-3 sm:grid-cols-[1fr_auto_auto_auto]">
            <div className="relative"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input className="input py-2 pl-9 text-sm" placeholder="Search candidates, skills, or jobs" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search applicants" /></div>
            <select className="select py-2 text-sm" value={jobFilter} onChange={(e) => setJobFilter(e.target.value)} aria-label="Filter by job"><option value="ALL">All jobs</option>{jobsList.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select>
            <select className="select py-2 text-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status"><option value="ALL">All statuses</option>{STATUS_OPTIONS.map((s) => <option key={s} value={s}>{APPLICATION_STATUS_LABELS[s]}</option>)}</select>
            <button type="button" onClick={() => setShortlistOnly((v) => !v)} aria-pressed={shortlistOnly} className={cn('chip justify-center py-2', shortlistOnly && 'chip-active')}>Shortlisted only</button>
          </div>

          {compareIds.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-xs">
              <span className="font-semibold text-ink">{compareIds.length} selected for comparison (pick 2–4)</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setCompareOpen(true)} disabled={compareIds.length < 2} className="btn btn-primary btn-sm">Compare selected</button>
                <button type="button" onClick={() => setCompareIds([])} className="btn btn-ghost btn-sm">Clear</button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {filtered.length === 0 && <p className="card p-8 text-center text-sm text-muted">No applicants match these filters.</p>}
            {filtered.map((a) => (
              <div key={a.id} className="card group flex items-start gap-2 p-3 transition-all hover:border-brand/30 hover:shadow-pop sm:p-4">
                <input
                  type="checkbox"
                  checked={compareIds.includes(a.id)}
                  disabled={!compareIds.includes(a.id) && compareIds.length >= 4}
                  onChange={(e) => setCompareIds((prev) => (e.target.checked ? (prev.includes(a.id) ? prev : [...prev, a.id].slice(0, 4)) : prev.filter((x) => x !== a.id)))}
                  className="mt-4 h-4 w-4 shrink-0 cursor-pointer accent-[var(--brand)]"
                  aria-label={`Select ${a.candidate.name} for comparison`}
                />
                <button type="button" onClick={() => openEditor(a)} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-3 rounded-xl p-1 text-left sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-soft font-display text-sm font-bold text-brand">{a.candidate.name.slice(0, 2).toUpperCase()}</span>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-ink group-hover:text-brand sm:text-base">{a.candidate.name}</p>
                      <p className="mt-0.5 truncate text-xs text-muted">{a.candidate.headline || 'Candidate'} · {a.candidate.location || 'Location not set'} · {a.candidate.yearsExperience} yr exp</p>
                      <p className="mt-1 text-xs text-muted">Applied to <span className="font-semibold text-ink">{a.job.title}</span> · {a.appliedAt ? timeAgo(a.appliedAt) : timeAgo(a.createdAt)}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                    <span className={cn('badge', STATUS_TONE[a.status] ?? 'bg-soft text-muted')}>{APPLICATION_STATUS_LABELS[a.status] ?? a.status}</span>
                    {a.shortlisted && <span className="badge bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">Shortlisted</span>}
                    {a.scorecards && a.scorecards.count > 0 && <span className="text-[11px] text-muted">{a.scorecards.count} scorecard{a.scorecards.count === 1 ? '' : 's'}{a.scorecards.averageRating != null ? ` · avg ${a.scorecards.averageRating.toFixed(1)}/5` : ''}</span>}
                    {a.resume && <span className="text-[11px] text-muted">Resume ATS {a.resume.atsScore}</span>}
                  </div>
                </button>
                <ShortlistButton applicationId={a.id} initial={Boolean(a.shortlisted)} compact onChange={(v) => setApps((prev) => prev.map((x) => (x.id === a.id ? { ...x, shortlisted: v } : x)))} className="mt-4 shrink-0" />
              </div>
            ))}
          </div>
        </>
      )}

      {openApp && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Applicant details">
          <div className="modal-panel max-w-4xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-soft font-display text-base font-bold text-brand">{openApp.candidate.name.slice(0, 2).toUpperCase()}</span>
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">{openApp.candidate.name}</h2>
                  <p className="text-sm text-muted">{openApp.candidate.headline || 'Candidate'} · {openApp.candidate.location || 'Location not set'}</p>
                  <p className="mt-1 text-xs text-muted">Applied to <Link href={`/jobs/${openApp.job.id}`} className="font-semibold text-brand hover:underline">{openApp.job.title}</Link> · {openApp.appliedAt ? formatDate(openApp.appliedAt) : '—'}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted"><a href={`mailto:${openApp.candidate.email}`} className="inline-flex items-center gap-1 text-brand hover:underline"><Mail size={12} />{openApp.candidate.email}</a>{openApp.coverLetter && <span className="inline-flex items-center gap-1"><MessageSquare size={12} />Cover letter included</span>}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <ShortlistButton applicationId={openApp.id} initial={Boolean(openApp.shortlisted)} onChange={(v) => setApps((prev) => prev.map((x) => (x.id === openApp.id ? { ...x, shortlisted: v } : x)))} />
                <button type="button" onClick={close} className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:bg-soft" aria-label="Close"><X size={18} /></button>
              </div>
            </div>

            {modalError && <Alert tone="error" className="mb-4">{modalError}</Alert>}
            {modalMsg && <Alert tone="success" className="mb-4">{modalMsg}</Alert>}

            <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
              {/* Candidate profile */}
              <div className="space-y-5">
                <section>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Profile summary</h3>
                  <p className="text-sm leading-relaxed text-ink/85">{openApp.candidate.summary || 'No summary provided.'}</p>
                </section>
                {openApp.candidate.skills.length > 0 && (
                  <section>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Skills</h3>
                    <div className="flex flex-wrap gap-1.5">{Array.from(new Set([...openApp.candidate.skills, ...openApp.candidate.technicalSkills, ...openApp.candidate.professionalSkills, ...openApp.candidate.transferableSkills])).slice(0, 30).map((s) => <span key={s} className="rounded-md bg-soft px-2 py-0.5 text-[11px] font-medium text-ink">{s}</span>)}</div>
                  </section>
                )}
                <section>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Experience</h3>
                  {openApp.candidate.experience.length === 0 ? <p className="text-sm text-muted">No experience listed.</p> : (
                    <div className="space-y-3">
                      {openApp.candidate.experience.map((exp, i) => (
                        <div key={i} className="rounded-xl border border-line bg-soft/30 p-3">
                          <p className="text-sm font-bold text-ink">{exp.title}</p>
                          <p className="text-xs text-muted">{exp.company}{exp.location ? ` · ${exp.location}` : ''} · {exp.startDate || '—'} – {exp.current ? 'Present' : exp.endDate || '—'}</p>
                          {exp.description && <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-muted">{exp.description}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                <section>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Education</h3>
                  {openApp.candidate.education.length === 0 ? <p className="text-sm text-muted">No education listed.</p> : openApp.candidate.education.map((ed, i) => <p key={i} className="text-sm text-ink">{ed.degree}{ed.field ? `, ${ed.field}` : ''} — {ed.institution} {ed.year ? `(${ed.year})` : ''}</p>)}
                </section>
                {(openApp.candidate.certifications.length > 0 || openApp.candidate.languages.length > 0) && (
                  <section className="grid gap-3 sm:grid-cols-2">
                    {openApp.candidate.certifications.length > 0 && <div><h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">Certifications</h3><p className="text-xs leading-relaxed text-muted">{openApp.candidate.certifications.join(', ')}</p></div>}
                    {openApp.candidate.languages.length > 0 && <div><h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">Languages</h3><p className="text-xs leading-relaxed text-muted">{openApp.candidate.languages.join(', ')}</p></div>}
                  </section>
                )}
                {openApp.coverLetter && (
                  <section>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Cover letter</h3>
                    <div className="generated-text max-h-64 overflow-y-auto rounded-xl border border-line bg-soft/40 p-3 text-ink">{openApp.coverLetter}</div>
                  </section>
                )}
                {openApp.resume && (
                  <section className="rounded-xl border border-line bg-soft/30 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div><p className="text-xs font-bold text-ink">Resume: {openApp.resume.name}</p><p className="text-[11px] text-muted">{openApp.resume.source === 'BUILDER' ? 'Built on JOBVANTA' : 'Uploaded'} · {openApp.resume.hasFile ? 'File on record' : 'Text on record'}</p></div>
                      <MatchRing score={openApp.resume.atsScore} size={40} stroke={4} />
                    </div>
                  </section>
                )}
              </div>

              {/* Employer actions */}
              <div className="space-y-5 lg:border-l lg:border-line lg:pl-6">
                <section>
                  <h3 className="mb-3 font-display text-sm font-bold text-ink">Pipeline status</h3>
                  <label htmlFor="ea-status" className="label">Stage</label>
                  <select id="ea-status" className="select" value={status} onChange={(e) => setStatus(e.target.value as ApplicationStatus)}>
                    {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{APPLICATION_STATUS_LABELS[s]}</option>)}
                  </select>
                  <label htmlFor="ea-notes" className="label mt-3">Private notes</label>
                  <textarea id="ea-notes" className="textarea min-h-[110px]" maxLength={8000} placeholder="Interview feedback, follow-up plans, salary discussion… (only your team sees these)" value={notes} onChange={(e) => setNotes(e.target.value)} />
                  <button type="button" onClick={save} disabled={saving} className="btn btn-primary btn-sm mt-3 w-full">{saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save changes</button>
                  <p className="mt-1.5 text-[11px] text-muted">Status changes notify the candidate in their JOBVANTA notifications.</p>
                </section>

                <section className="border-t border-line pt-5">
                  <InterviewScheduler applicationId={openApp.id} />
                </section>

                <section className="border-t border-line pt-5">
                  <ScorecardPanel applicationId={openApp.id} />
                </section>

                <section className="border-t border-line pt-5">
                  <h3 className="mb-1 font-display text-sm font-bold text-ink">Message candidate</h3>
                  <p className="mb-3 text-[11px] leading-relaxed text-muted">Sent through JOBVANTA notifications. The candidate&apos;s email is not used unless they reply.</p>
                  <form onSubmit={sendMessage} className="space-y-3">
                    <div><label htmlFor="ea-subject" className="label text-xs">Subject</label><input id="ea-subject" className="input py-2 text-sm" maxLength={160} value={subject} onChange={(e) => setSubject(e.target.value)} required /></div>
                    <div><label htmlFor="ea-body" className="label text-xs">Message</label><textarea id="ea-body" className="textarea min-h-[100px] text-sm" maxLength={5000} placeholder="Hi, thanks for applying. We'd love to schedule a short call…" value={body} onChange={(e) => setBody(e.target.value)} required /></div>
                    <button type="submit" disabled={messaging || body.trim().length < 5} className="btn btn-secondary btn-sm w-full">{messaging ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} className="text-brand" />} Send message</button>
                  </form>
                </section>
              </div>
            </div>
          </div>
        </div>
      )}

      {compareOpen && compareIds.length >= 2 && (
        <CandidateCompare ids={compareIds} onClose={() => setCompareOpen(false)} />
      )}
    </div>
  );
}
