'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, ExternalLink, Flag, Loader2, Send, X } from 'lucide-react';
import type { JobWithMatch } from '@/lib/types';
import { Alert } from './ui';

const REPORT_REASONS = [
  { value: 'FRAUD', label: 'Scam or fraud' },
  { value: 'MISLEADING', label: 'Misleading information' },
  { value: 'EXPIRED', label: 'Job is no longer available' },
  { value: 'DISCRIMINATORY', label: 'Discriminatory content' },
  { value: 'OTHER', label: 'Something else' },
];

export function JobActions({
  job,
  application,
  resumes,
  canApply,
}: {
  job: JobWithMatch;
  application: { id: string; status: string; coverLetter: string | null } | null;
  resumes: Array<{ id: string; title: string; isPrimary: boolean }>;
  canApply: boolean;
}) {
  const router = useRouter();
  const [app, setApp] = useState(application);
  const [open, setOpen] = useState(false);
  const [resumeId, setResumeId] = useState(resumes.find((r) => r.isPrimary)?.id ?? resumes[0]?.id ?? '');
  const [coverLetter, setCoverLetter] = useState(application?.coverLetter ?? '');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('EXPIRED');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reported, setReported] = useState(false);

  const closed = job.status !== 'ACTIVE';
  const isInternal = Boolean(job.employerId);
  const hasApplied = Boolean(app && !['SAVED', 'PLANNING'].includes(app.status));

  async function trackExternal() {
    setBusy('external');
    setError('');
    try {
      const res = await fetch(`/api/jobs/${job.id}/apply`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'EXTERNAL' }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not record this application.');
      if (data.application) setApp({ id: data.application.id, status: data.application.status, coverLetter: data.application.coverLetter ?? null });
      setNotice(data.alreadyApplied ? 'This application is already in your tracker.' : 'Application recorded in your tracker. You can update its status or notes at any time.');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not record this application.');
    } finally {
      setBusy('');
    }
  }

  async function submitInternal(e: React.FormEvent) {
    e.preventDefault();
    setBusy('internal');
    setError('');
    try {
      const res = await fetch(`/api/jobs/${job.id}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'INTERNAL', resumeId: resumeId || null, coverLetter }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not submit your application.');
      if (data.application) setApp({ id: data.application.id, status: data.application.status, coverLetter: data.application.coverLetter ?? null });
      setOpen(false);
      setNotice(data.alreadyApplied ? 'You already applied to this role.' : 'Application submitted to the employer on JOBVANTA.');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit your application.');
    } finally {
      setBusy('');
    }
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    setReportBusy(true);
    try {
      const res = await fetch(`/api/jobs/${job.id}/report`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: reportReason, details: reportDetails }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not send report.');
      setReported(true);
      setReportOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send report.');
    } finally {
      setReportBusy(false);
    }
  }

  return (
    <div className="w-full">
      {notice && (
        <Alert tone="success" className="mb-3">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span>{notice}</span>
            {app && <Link href={`/applications?open=${app.id}`} className="font-bold underline">Open in Applications</Link>}
          </span>
        </Alert>
      )}
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}

      {canApply ? (
        <>
          {closed ? (
            <div className="rounded-xl border border-line bg-soft px-4 py-3 text-sm text-muted">This listing is closed and no longer accepts applications.</div>
          ) : hasApplied && app ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-900 dark:bg-emerald-950/40">
              <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-300" />
              <span className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">Application {isInternal ? 'submitted' : 'tracked'} · {app.status.replaceAll('_', ' ').toLowerCase()}</span>
              <Link href={`/applications?open=${app.id}`} className="ml-auto text-xs font-bold text-emerald-700 underline dark:text-emerald-300">Track it</Link>
            </div>
          ) : isInternal ? (
            <div className="flex flex-wrap gap-2.5">
              <button type="button" onClick={() => setOpen(true)} className="btn btn-primary"><Send size={16} /> Apply on JOBVANTA</button>
              <span className="self-center text-xs text-muted">Your application goes directly to the employer&apos;s dashboard.</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <a href={job.applicationUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-primary">Apply on {job.sourceName?.split('·')[0]?.trim() || 'employer site'} <ExternalLink size={15} /></a>
              <button type="button" onClick={trackExternal} disabled={busy === 'external'} className="btn btn-secondary">
                {busy === 'external' ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} I applied — track it
              </button>
            </div>
          )}
          {!isInternal && !closed && !hasApplied && (
            <p className="mt-2 text-xs leading-relaxed text-muted">JOBVANTA opens the employer&apos;s official application page in a new tab. It does not submit anything there — come back and mark it applied once you finish.</p>
          )}
        </>
      ) : (
        <div className="rounded-xl border border-line bg-soft px-4 py-3 text-sm text-muted">You are previewing this listing with an employer account. Sign in as a job seeker to apply.</div>
      )}

      {/* Internal apply modal */}
      {open && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Apply on JOBVANTA">
          <div className="modal-panel">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Apply to {job.companyName}</h2>
                <p className="mt-1 text-sm text-muted">{job.title} · {job.location}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-muted hover:bg-soft" aria-label="Close"><X size={18} /></button>
            </div>
            <form onSubmit={submitInternal} className="space-y-4">
              <div>
                <label htmlFor="apply-resume" className="label">Resume</label>
                {resumes.length > 0 ? (
                  <select id="apply-resume" className="select" value={resumeId} onChange={(e) => setResumeId(e.target.value)}>
                    <option value="">No resume selected</option>
                    {resumes.map((r) => <option key={r.id} value={r.id}>{r.title}{r.isPrimary ? ' (primary)' : ''}</option>)}
                  </select>
                ) : (
                  <Alert tone="warning">You have no resumes yet. You can still apply, but adding a resume helps employers. <Link href="/resume" className="font-bold underline">Add one</Link></Alert>
                )}
              </div>
              <div>
                <label htmlFor="apply-cover" className="label">Cover letter <span className="font-normal text-muted">(optional)</span></label>
                <textarea id="apply-cover" className="textarea min-h-[150px]" maxLength={20000} placeholder="Tell the employer why you are a strong fit. You can generate a draft with the AI tools on this page first." value={coverLetter} onChange={(e) => setCoverLetter(e.target.value)} />
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="btn btn-secondary">Cancel</button>
                <button type="submit" disabled={busy === 'internal'} className="btn btn-primary">{busy === 'internal' ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />} Submit application</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report */}
      <div className="mt-4">
        {reported ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted"><CheckCircle2 size={13} className="text-emerald-500" /> Thanks — our team will review this listing.</span>
        ) : (
          <button type="button" onClick={() => setReportOpen(true)} className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"><Flag size={13} /> Report this listing</button>
        )}
      </div>
      {reportOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Report listing">
          <div className="modal-panel max-w-lg">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Report this listing</h2>
                <p className="mt-1 text-sm text-muted">Tell us what looks wrong. Reports go to the JOBVANTA moderation team.</p>
              </div>
              <button type="button" onClick={() => setReportOpen(false)} className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-muted hover:bg-soft" aria-label="Close"><X size={18} /></button>
            </div>
            <form onSubmit={submitReport} className="space-y-4">
              <div>
                <label htmlFor="report-reason" className="label">Reason</label>
                <select id="report-reason" className="select" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                  {REPORT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="report-details" className="label">Details <span className="font-normal text-muted">(optional)</span></label>
                <textarea id="report-details" className="textarea" maxLength={1500} placeholder="What should we know?" value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setReportOpen(false)} className="btn btn-secondary">Cancel</button>
                <button type="submit" disabled={reportBusy} className="btn btn-danger">{reportBusy ? <Loader2 size={15} className="animate-spin" /> : <Flag size={14} />} Send report</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
