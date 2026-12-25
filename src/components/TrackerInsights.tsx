'use client';

import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Clock, Loader2, TrendingUp } from 'lucide-react';
import type { TrackerInsights as TrackerInsightsData } from '@/lib/tracker-insights';
import { Alert } from './ui';

const STAGE_BAR_TONE: Record<string, string> = {
  SAVED: 'bg-slate-400',
  PLANNING: 'bg-slate-400',
  APPLIED: 'bg-blue-500',
  INTERVIEW_SCHEDULED: 'bg-violet-500',
  INTERVIEW_COMPLETED: 'bg-indigo-500',
  OFFER: 'bg-emerald-500',
  REJECTED: 'bg-rose-400',
  HIRED: 'bg-teal-500',
};

export function TrackerInsights() {
  const [insights, setInsights] = useState<TrackerInsightsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/applications/insights', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not load tracker insights.');
      setInsights(data.insights as TrackerInsightsData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load tracker insights.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <Alert tone="error" className="mb-5">
        {error}{' '}
        <button type="button" onClick={load} className="font-bold underline">Try again</button>
      </Alert>
    );
  }

  if (loading && !insights) {
    return (
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-hidden>
        {[1, 2, 3, 4].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl border border-line bg-card" />)}
      </div>
    );
  }

  if (!insights) return null;

  if (!insights.hasData) {
    return (
      <div className="card mb-5 flex items-start gap-3 p-4 sm:items-center sm:p-5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><BarChart3 size={17} /></span>
        <div>
          <p className="font-display text-sm font-bold text-ink">Your application insights</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">Save or apply to your first job, then your response rate, interview rate, offer rate, and stage funnel will appear here.</p>
        </div>
      </div>
    );
  }

  const hasSubmitted = insights.hasSubmitted;
  const effectiveMax = Math.max(1, ...insights.byStage.map((s) => s.count));

  const tiles = [
    {
      label: 'Submitted',
      value: String(insights.submitted),
      hint: `${insights.saved} saved or planning · ${insights.active} in progress`,
    },
    {
      label: 'Response rate',
      value: hasSubmitted ? `${insights.responseRate}%` : '—',
      hint: hasSubmitted ? `${insights.heardBack} of ${insights.submitted} moved past Applied` : 'Apply to a job to unlock rates',
    },
    {
      label: 'Interview rate',
      value: hasSubmitted ? `${insights.interviewRate}%` : '—',
      hint: hasSubmitted ? `${insights.interviews} reached interview, offer, or hire` : 'No submitted applications yet',
    },
    {
      label: 'Offer rate',
      value: hasSubmitted ? `${insights.offerRate}%` : '—',
      hint: hasSubmitted ? `${insights.offers} offer${insights.offers === 1 ? '' : 's'} · ${insights.hired} hired` : 'No submitted applications yet',
    },
  ];

  return (
    <section className="card mb-5 p-4 sm:p-5" aria-label="Application insights" aria-busy={loading}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-soft text-brand"><TrendingUp size={16} /></span>
          <div>
            <h2 className="font-display text-sm font-bold text-ink sm:text-base">Your application insights</h2>
            <p className="text-[11px] text-muted">Calculated from your tracker. {insights.total} tracked application{insights.total === 1 ? '' : 's'}.</p>
          </div>
        </div>
        {loading && <span className="inline-flex items-center gap-1.5 text-[11px] text-muted"><Loader2 size={12} className="animate-spin" /> Updating…</span>}
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border border-line bg-soft/30 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t.label}</p>
            <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-ink sm:text-2xl">{t.value}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted">{t.hint}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted">Stage funnel</h3>
          <div className="space-y-2">
            {insights.byStage.map((s) => (
              <div key={s.status} className="flex items-center gap-2.5">
                <span className="w-[128px] shrink-0 truncate text-xs text-ink sm:w-[150px]" title={s.label}>{s.label}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-soft">
                  <div
                    className={`h-full rounded-full ${STAGE_BAR_TONE[s.status] ?? 'bg-slate-400'}`}
                    style={{ width: `${Math.max(3, Math.round((s.count / effectiveMax) * 100))}%` }}
                  />
                </div>
                <span className="w-7 shrink-0 text-right text-xs font-bold tabular-nums text-ink">{s.count}</span>
              </div>
            ))}
          </div>
          {insights.averageDaysToResponse != null && (
            <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-soft/40 px-2.5 py-2 text-[11px] leading-relaxed text-muted">
              <Clock size={13} className="mt-0.5 shrink-0 text-brand" />
              <span>
                Average <strong className="font-semibold text-ink">{insights.averageDaysToResponse} days</strong> from applying to the latest update on {insights.averageDaysSample} application{insights.averageDaysSample === 1 ? '' : 's'} at interview stage or later. Stage history is not stored, so this is an estimate.
              </span>
            </p>
          )}
        </div>

        <div>
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted">By source</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[380px] text-xs">
              <thead>
                <tr className="border-b border-line text-left text-[10px] font-bold uppercase tracking-wide text-muted">
                  <th scope="col" className="py-1.5 pr-2">Source</th>
                  <th scope="col" className="py-1.5 pr-2 text-right">Submitted</th>
                  <th scope="col" className="py-1.5 pr-2 text-right">Heard back</th>
                  <th scope="col" className="py-1.5 pr-2 text-right">Response</th>
                  <th scope="col" className="py-1.5 text-right">Interview</th>
                </tr>
              </thead>
              <tbody>
                {insights.bySource.map((s) => (
                  <tr key={s.source} className="border-b border-line/70 last:border-0">
                    <td className="py-2 pr-2 font-semibold text-ink">{s.label}</td>
                    <td className="py-2 pr-2 text-right tabular-nums text-muted">{s.submitted}</td>
                    <td className="py-2 pr-2 text-right tabular-nums text-muted">{s.heardBack}</td>
                    <td className="py-2 pr-2 text-right font-semibold tabular-nums text-ink">{s.submitted > 0 ? `${s.responseRate}%` : '—'}</td>
                    <td className="py-2 text-right font-semibold tabular-nums text-ink">{s.submitted > 0 ? `${s.interviewRate}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!hasSubmitted && <p className="mt-2 text-[11px] text-muted">Rates unlock after your first submitted application.</p>}
        </div>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-muted">
        Response rate counts applications that moved past Applied to any later stage, including rejections. Interview rate counts applications that reached an interview, offer, or hire. Only submitted applications count in rates.
      </p>
    </section>
  );
}
