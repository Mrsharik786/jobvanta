'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Download, Loader2, Plus, X } from 'lucide-react';
import { Alert } from './ui';
import { cn, formatDateTime, toDateTimeInput } from '@/lib/utils';

interface Slot {
  id: string;
  startAt: string;
  durationMinutes: number;
  mode: string;
  location: string;
  note: string;
  status: string;
}

const MODE_LABELS: Record<string, string> = {
  VIDEO: 'Video call',
  PHONE: 'Phone call',
  ONSITE: 'On-site',
  OTHER: 'Other',
};

const STATUS_LABELS: Record<string, string> = {
  PROPOSED: 'Proposed',
  CONFIRMED: 'Confirmed',
  DECLINED: 'Declined',
  CANCELLED: 'Withdrawn',
};

const STATUS_TONE: Record<string, string> = {
  PROPOSED: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  CONFIRMED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  DECLINED: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  CANCELLED: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

/**
 * Employer-side interview scheduler. Propose times for a candidate to accept or
 * decline; confirmed interviews can be downloaded as a calendar (.ics) file.
 */
export function InterviewScheduler({ applicationId }: { applicationId: string }) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [startAt, setStartAt] = useState('');
  const [duration, setDuration] = useState('45');
  const [mode, setMode] = useState('VIDEO');
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/employer/applications/${applicationId}/slots`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not load interview times.');
      setSlots(data.slots ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load interview times.');
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    setLoading(true);
    setError('');
    setMsg('');
    setSlots([]);
    setFormOpen(false);
    setStartAt('');
    setLocation('');
    setNote('');
    setMode('VIDEO');
    setDuration('45');
    load();
  }, [load]);

  async function propose(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMsg('');
    if (!startAt) {
      setError('Choose a date and time to propose.');
      return;
    }
    const start = new Date(startAt);
    if (Number.isNaN(start.getTime())) {
      setError('Enter a valid date and time.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/employer/applications/${applicationId}/slots`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startAt: start.toISOString(),
          durationMinutes: Number(duration),
          mode,
          location: location.trim(),
          note: note.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not propose this time.');
      setSlots((prev) => [...prev, data.slot as Slot].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()));
      setMsg('Time proposed. The candidate is notified and can accept or decline it.');
      setStartAt('');
      setLocation('');
      setNote('');
      setFormOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not propose this time.');
    } finally {
      setSubmitting(false);
    }
  }

  async function cancel(slotId: string) {
    setCancelling(slotId);
    setError('');
    setMsg('');
    try {
      const res = await fetch(`/api/employer/applications/${applicationId}/slots/${slotId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CANCEL' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not withdraw this time.');
      setSlots((prev) => prev.map((s) => (s.id === slotId ? (data.slot as Slot) : s)));
      setMsg('Time withdrawn. The candidate can no longer accept it.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not withdraw this time.');
    } finally {
      setCancelling(null);
    }
  }

  return (
    <section aria-label="Interview scheduling">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-ink">
          <CalendarClock size={15} className="text-brand" /> Interview scheduling
        </h3>
        {!formOpen && (
          <button type="button" onClick={() => { setFormOpen(true); setError(''); setMsg(''); }} className="btn btn-secondary btn-sm">
            <Plus size={13} /> Propose time
          </button>
        )}
      </div>
      <p className="mb-3 text-[11px] leading-relaxed text-muted">Propose one or more times. The candidate accepts or declines in JOBVANTA. Accepted interviews move the application to Interview Scheduled.</p>

      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      {msg && <Alert tone="success" className="mb-3">{msg}</Alert>}

      {formOpen && (
        <form onSubmit={propose} className="mb-4 space-y-3 rounded-xl border border-line bg-soft/40 p-3">
          <div>
            <label htmlFor="is-start" className="label text-xs">Date &amp; time</label>
            <input id="is-start" type="datetime-local" className="input py-2 text-sm" min={toDateTimeInput(new Date())} value={startAt} onChange={(e) => setStartAt(e.target.value)} required />
            <p className="hint">Shown in your local timezone. The candidate sees it in theirs.</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="is-duration" className="label text-xs">Duration</label>
              <select id="is-duration" className="select py-2 text-sm" value={duration} onChange={(e) => setDuration(e.target.value)}>
                {['30', '45', '60', '90'].map((d) => <option key={d} value={d}>{d} minutes</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="is-mode" className="label text-xs">Format</label>
              <select id="is-mode" className="select py-2 text-sm" value={mode} onChange={(e) => setMode(e.target.value)}>
                {Object.entries(MODE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="is-location" className="label text-xs">Location or meeting link</label>
            <input id="is-location" className="input py-2 text-sm" maxLength={500} placeholder={mode === 'VIDEO' ? 'https://meet.example.com/…' : mode === 'PHONE' ? 'Phone number or call details' : 'Office address'} value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div>
            <label htmlFor="is-note" className="label text-xs">Note for the candidate (optional)</label>
            <textarea id="is-note" className="textarea min-h-[70px] text-sm" maxLength={1000} placeholder="Who they will meet, what to prepare…" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={submitting} className="btn btn-primary btn-sm">{submitting ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Send time to candidate</button>
            <button type="button" onClick={() => { setFormOpen(false); setError(''); }} className="btn btn-ghost btn-sm">Cancel</button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="flex items-center gap-2 text-xs text-muted"><Loader2 size={13} className="animate-spin" /> Loading interview times…</p>
      ) : slots.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-soft/30 p-3 text-xs leading-relaxed text-muted">No interview times proposed yet. Use “Propose time” to offer the candidate a slot.</p>
      ) : (
        <div className="space-y-2">
          {slots.map((slot) => {
            const isProposed = slot.status === 'PROPOSED';
            const isConfirmed = slot.status === 'CONFIRMED';
            const past = new Date(slot.startAt).getTime() <= Date.now();
            return (
              <div key={slot.id} className={cn('rounded-xl border bg-card p-3', isConfirmed ? 'border-emerald-300 dark:border-emerald-800' : 'border-line')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink">{formatDateTime(slot.startAt)}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{slot.durationMinutes} min · {MODE_LABELS[slot.mode] ?? slot.mode}</p>
                  </div>
                  <span className={cn('badge shrink-0', STATUS_TONE[slot.status] ?? 'bg-soft text-muted')}>{STATUS_LABELS[slot.status] ?? slot.status}</span>
                </div>
                {slot.location && (
                  <p className="mt-1.5 break-words text-[11px] text-muted">
                    {/^https?:\/\//i.test(slot.location) ? (
                      <a href={slot.location} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand hover:underline">{slot.location}</a>
                    ) : (
                      slot.location
                    )}
                  </p>
                )}
                {slot.note && <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-muted">{slot.note}</p>}
                {isProposed && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => cancel(slot.id)} disabled={cancelling !== null} className="btn btn-ghost btn-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50">
                      {cancelling === slot.id ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />} Withdraw
                    </button>
                    {past && <span className="text-[11px] text-muted">This time has passed. Withdraw it and propose a new one.</span>}
                  </div>
                )}
                {isConfirmed && (
                  <div className="mt-2.5">
                    <a href={`/api/applications/${applicationId}/interview.ics?slotId=${slot.id}`} className="btn btn-secondary btn-sm">
                      <Download size={13} /> Add to calendar (.ics)
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
