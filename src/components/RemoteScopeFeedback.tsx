'use client';

import { useState } from 'react';
import { CheckCircle2, Flag, Info, Loader2 } from 'lucide-react';
import { REMOTE_SCOPE_LABELS, type RemoteScope } from '@/lib/remote-prefs';
import { cn } from '@/lib/utils';
import { Alert } from './ui';

const SCOPE_OPTIONS: Array<{ value: RemoteScope | 'NOT_REMOTE'; label: string }> = [
  { value: 'WORLDWIDE', label: 'Worldwide' },
  { value: 'REGION', label: 'Region limited' },
  { value: 'COUNTRY', label: 'Country only' },
  { value: 'UNKNOWN', label: 'Region not stated' },
  { value: 'NOT_REMOTE', label: 'Not a remote job' },
];

/**
 * Shows the exact listing words behind the remote eligibility label and lets
 * the signed-in user suggest a different label. Suggestions go to the same
 * moderation reports queue as other listing reports.
 */
export function RemoteScopeFeedback({
  jobId,
  currentScope,
  evidence,
  evidenceSource,
}: {
  jobId: string;
  currentScope: RemoteScope;
  evidence: string | null;
  evidenceSource: 'location' | 'description' | 'title' | null;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  const currentLabel = REMOTE_SCOPE_LABELS[currentScope] ?? 'Region not stated';
  const sourceLabel = evidenceSource === 'location' ? 'Location' : evidenceSource === 'title' ? 'Title' : evidenceSource === 'description' ? 'Description' : null;

  async function suggest(value: RemoteScope | 'NOT_REMOTE') {
    if (busy) return;
    setBusy(value);
    setError('');
    const suggested = value === 'NOT_REMOTE' ? 'Not a remote job' : REMOTE_SCOPE_LABELS[value];
    try {
      const res = await fetch(`/api/jobs/${jobId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: 'REMOTE_LABEL',
          details: `Suggested label: ${suggested}. Current label: ${currentLabel}. Evidence: ${evidence ? `"${evidence}" (${sourceLabel ?? 'listing'})` : 'none'}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) throw new Error('Sign in again to send a label suggestion.');
      if (!res.ok) throw new Error(data?.error || 'Could not send your suggestion.');
      setSent(suggested);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send your suggestion.');
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="card p-5 sm:p-6" aria-label="Remote eligibility label">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Remote eligibility</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="badge bg-brand-soft text-brand">{currentLabel}</span>
            <span className="text-[11px] text-muted">Read from the listing location and text only</span>
          </div>
        </div>
        {sent ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 size={14} /> Suggestion sent: {sent}
          </span>
        ) : (
          <button type="button" onClick={() => setOpen((v) => !v)} className="btn btn-secondary btn-sm" aria-expanded={open}>
            <Flag size={13} /> Suggest a different label
          </button>
        )}
      </div>

      <div className="mt-3 rounded-xl border border-line bg-soft/50 p-3.5 text-sm leading-relaxed text-ink/85">
        {evidence ? (
          <>
            <span className="text-[11px] font-bold uppercase tracking-wide text-muted">{sourceLabel ?? 'Listing'} says:</span>{' '}
            <q className="font-medium">“{evidence}”</q>
          </>
        ) : (
          <span className="text-muted">
            This listing does not name a hiring region, country, or “work from anywhere”, so it stays in Region not stated.
          </span>
        )}
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
        <Info size={12} className="mt-0.5 shrink-0 text-brand" />
        Labels are a reading of the listing words, not a promise from the employer. Always check the original listing and company site before you apply.
      </p>

      {open && !sent && (
        <div className="mt-4 rounded-xl border border-line p-3.5">
          <p className="text-xs font-bold text-ink">What should this label be?</p>
          <p className="mt-0.5 text-[11px] text-muted">Your suggestion goes to the JOBVANTA moderation team. It does not change the label by itself.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {SCOPE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                disabled={Boolean(busy) || (option.value === currentScope && currentScope !== 'UNKNOWN')}
                onClick={() => suggest(option.value)}
                className={cn('btn btn-secondary btn-sm', option.value === currentScope && 'opacity-50')}
              >
                {busy === option.value && <Loader2 size={13} className="animate-spin" />}
                {option.label}
              </button>
            ))}
          </div>
          {error && <Alert tone="error" className="mt-3">{error}</Alert>}
        </div>
      )}
    </section>
  );
}
