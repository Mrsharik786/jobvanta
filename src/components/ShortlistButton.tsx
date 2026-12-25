'use client';

import { useState } from 'react';
import { Bookmark, BookmarkCheck, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ShortlistButtonProps {
  applicationId: string;
  initial: boolean;
  /** Icon-only on small spaces; the label stays available to screen readers. */
  compact?: boolean;
  onChange?: (shortlisted: boolean) => void;
  className?: string;
}

/**
 * Self-contained shortlist toggle. Calls the employer shortlist API and keeps
 * its own optimistic-safe state. Stops click propagation so it can sit next to
 * clickable applicant cards.
 */
export function ShortlistButton({ applicationId, initial, compact = false, onChange, className }: ShortlistButtonProps) {
  const [shortlisted, setShortlisted] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    const next = !shortlisted;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/employer/applications/${applicationId}/shortlist`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shortlisted: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not update the shortlist.');
      const value = Boolean(data?.application?.shortlisted);
      setShortlisted(value);
      onChange?.(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the shortlist.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className={cn('inline-flex flex-col items-start gap-1', className)}>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={shortlisted}
        title={shortlisted ? 'Shortlisted — click to remove' : 'Shortlist this candidate'}
        className={cn(
          'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors disabled:opacity-60',
          shortlisted
            ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
            : 'border-line bg-card text-muted hover:bg-soft hover:text-ink',
        )}
      >
        {busy ? <Loader2 size={14} className="animate-spin" /> : shortlisted ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
        {compact ? <span className="sr-only">{shortlisted ? 'Shortlisted' : 'Shortlist'}</span> : <span>{shortlisted ? 'Shortlisted' : 'Shortlist'}</span>}
      </button>
      {error && (
        <span role="alert" className="max-w-[220px] text-[11px] font-medium leading-snug text-rose-600 dark:text-rose-400">
          {error}
        </span>
      )}
    </span>
  );
}
