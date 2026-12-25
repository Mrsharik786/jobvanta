'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BarChart3, Building2, Info, Loader2, MapPin, Search } from 'lucide-react';
import type { SalaryInsights as SalaryInsightsData, SalaryInsightGroup } from '@/lib/salary-insights';
import { formatMoney } from '@/lib/utils';
import { Alert, EmptyState } from './ui';

interface CountryOption {
  value: string;
  label: string;
}

interface Filters {
  q: string;
  country: string;
  location: string;
}

function rangeLabel(min: number | null, max: number | null): string {
  if (min == null && max == null) return '—';
  if (min != null && max != null) {
    return min === max ? formatMoney(min, 'USD') : `${formatMoney(min, 'USD')} – ${formatMoney(max, 'USD')}`;
  }
  return formatMoney(min ?? max, 'USD');
}

function GroupTable({ groups, labelHeader, countHeader }: { groups: SalaryInsightGroup[]; labelHeader: string; countHeader: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-[11px] font-bold uppercase tracking-wide text-muted">
            <th scope="col" className="py-2 pr-3">{labelHeader}</th>
            <th scope="col" className="py-2 pr-3 text-right">{countHeader}</th>
            <th scope="col" className="py-2 pr-3 text-right">Median range</th>
            <th scope="col" className="py-2 text-right">Median midpoint</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.label} className="border-b border-line/70 last:border-0">
              <td className="max-w-[220px] truncate py-2.5 pr-3 font-semibold text-ink" title={g.label}>{g.label}</td>
              <td className="py-2.5 pr-3 text-right tabular-nums text-muted">{g.count}</td>
              <td className="whitespace-nowrap py-2.5 pr-3 text-right tabular-nums text-ink">{rangeLabel(g.medianMin, g.medianMax)}</td>
              <td className="whitespace-nowrap py-2.5 text-right font-semibold tabular-nums text-ink">{formatMoney(g.medianMid, 'USD')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SkeletonCards() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden>
      {[1, 2, 3, 4].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl border border-line bg-card" />)}
    </div>
  );
}

export function SalaryInsights({ countries }: { countries: CountryOption[] }) {
  const [q, setQ] = useState('');
  const [country, setCountry] = useState('');
  const [location, setLocation] = useState('');
  const [insights, setInsights] = useState<SalaryInsightsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (filters: Filters) => {
    setLoading(true);
    setError('');
    try {
      const sp = new URLSearchParams();
      if (filters.q.trim()) sp.set('q', filters.q.trim());
      if (filters.country) sp.set('country', filters.country);
      if (filters.location.trim()) sp.set('location', filters.location.trim());
      const res = await fetch(`/api/insights/salary?${sp.toString()}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not load pay insights.');
      setInsights(data.insights as SalaryInsightsData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load pay insights.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load({ q: '', country: '', location: '' });
  }, [load]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    load({ q, country, location });
  }

  function clear() {
    setQ('');
    setCountry('');
    setLocation('');
    load({ q: '', country: '', location: '' });
  }

  const hasFilters = Boolean(q.trim() || country || location.trim());
  const jobsHref = (() => {
    const sp = new URLSearchParams();
    if (q.trim()) sp.set('q', q.trim());
    if (country) sp.set('country', country);
    if (location.trim()) sp.set('location', location.trim());
    sp.set('sort', 'salary');
    return `/jobs?${sp.toString()}`;
  })();

  const filterSummary = insights
    ? [
        insights.filters.q ? `Role: “${insights.filters.q}”` : '',
        insights.filters.countryName ? `Country: ${insights.filters.countryName}` : '',
        insights.filters.location ? `Location: ${insights.filters.location}` : '',
      ].filter(Boolean)
    : [];

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="card grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-end">
        <div>
          <label htmlFor="si-q" className="label text-xs">Role or keyword</label>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id="si-q"
              className="input py-2 pl-9 text-sm"
              placeholder="e.g. software engineer, nurse, warehouse"
              maxLength={80}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>
        <div>
          <label htmlFor="si-country" className="label text-xs">Country <span className="font-normal text-muted">(from location text)</span></label>
          <select id="si-country" className="select py-2 text-sm" value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="">Any country</option>
            {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="si-location" className="label text-xs">Location <span className="font-normal text-muted">(optional)</span></label>
          <input
            id="si-location"
            className="input py-2 text-sm"
            placeholder="e.g. Austin, London, Remote"
            maxLength={80}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <button type="submit" disabled={loading} className="btn btn-primary py-2.5">
            {loading ? <Loader2 size={15} className="animate-spin" /> : <BarChart3 size={15} />}
            Show pay
          </button>
          {hasFilters && (
            <button type="button" onClick={clear} disabled={loading} className="btn btn-secondary py-2.5">Clear</button>
          )}
        </div>
      </form>

      <div aria-live="polite" aria-busy={loading} className="space-y-6">
        {importantBlocks({ loading, error, insights, hasFilters, jobsHref, retry: () => load({ q, country, location }) })}
      </div>
    </div>
  );

  function importantBlocks({
    loading,
    error,
    insights,
    hasFilters,
    jobsHref,
    retry,
  }: {
    loading: boolean;
    error: string;
    insights: SalaryInsightsData | null;
    hasFilters: boolean;
    jobsHref: string;
    retry: () => void;
  }) {
    if (error) {
      return (
        <Alert tone="error">
          {error}{' '}
          <button type="button" onClick={retry} className="font-bold underline">Try again</button>
        </Alert>
      );
    }

    if (!insights) return <SkeletonCards />;

    return (
      <>
        {loading && (
          <div className="flex items-center gap-2 text-xs text-muted"><Loader2 size={13} className="animate-spin" /> Updating pay insights…</div>
        )}

        {filterSummary.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="font-semibold text-ink">Showing:</span>
            {filterSummary.map((f) => <span key={f} className="chip cursor-default">{f}</span>)}
          </div>
        )}

        {insights.totalActiveJobs === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No active listings match these filters"
            description="Try a broader role keyword, remove the location, or pick another country. Only active listings are counted."
            action={<Link href="/jobs" className="btn btn-secondary">Browse all jobs</Link>}
          />
        ) : insights.paidJobs === 0 ? (
          <>
            <EmptyState
              icon={BarChart3}
              title="No published pay for these filters"
              description={`None of the ${insights.totalActiveJobs.toLocaleString('en-US')} active listing${insights.totalActiveJobs === 1 ? '' : 's'} matching this search states a pay range. JOBVANTA does not estimate missing pay.`}
              action={<Link href={jobsHref} className="btn btn-secondary">Browse matching jobs</Link>}
            />
            <div className="card flex items-start gap-3 p-4 text-xs leading-relaxed text-muted sm:p-5">
              <Info size={15} className="mt-0.5 shrink-0 text-brand" />
              <p>{insights.methodology} {insights.currencyNote}</p>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="stat-card">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted sm:text-xs">Listings with published pay</p>
                <p className="mt-1 font-display text-2xl font-extrabold text-ink">{insights.paidJobs.toLocaleString('en-US')}</p>
                <p className="mt-0.5 text-xs text-muted">{insights.coveragePct}% of {insights.totalActiveJobs.toLocaleString('en-US')} active matching listing{insights.totalActiveJobs === 1 ? '' : 's'}</p>
              </div>
              <div className="stat-card">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted sm:text-xs">Median pay range</p>
                <p className="mt-1 font-display text-xl font-extrabold text-ink sm:text-2xl">{rangeLabel(insights.medianMin, insights.medianMax)}</p>
                <p className="mt-0.5 text-xs text-muted">Midpoint: {formatMoney(insights.medianMid, 'USD')} per year</p>
              </div>
              <div className="stat-card">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted sm:text-xs">Lower quartile <span className="font-normal normal-case">(25th pct)</span></p>
                <p className="mt-1 font-display text-2xl font-extrabold text-ink">{formatMoney(insights.p25Mid, 'USD')}</p>
                <p className="mt-0.5 text-xs text-muted">25% of paid listings have a lower midpoint</p>
              </div>
              <div className="stat-card">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted sm:text-xs">Upper quartile <span className="font-normal normal-case">(75th pct)</span></p>
                <p className="mt-1 font-display text-2xl font-extrabold text-ink">{formatMoney(insights.p75Mid, 'USD')}</p>
                <p className="mt-0.5 text-xs text-muted">25% of paid listings have a higher midpoint</p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="card p-5 sm:p-6">
                <div className="mb-3 flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-soft text-brand"><BarChart3 size={16} /></span>
                  <div>
                    <h2 className="font-display text-base font-bold text-ink">Pay by seniority</h2>
                    <p className="text-[11px] text-muted">Only levels with at least 3 paid listings are shown.</p>
                  </div>
                </div>
                {insights.bySeniority.length === 0 ? (
                  <p className="rounded-xl border border-line bg-soft/40 p-4 text-xs leading-relaxed text-muted">
                    Not enough paid listings per seniority level to show a breakdown yet (at least 3 per level are needed).
                  </p>
                ) : (
                  <GroupTable groups={insights.bySeniority} labelHeader="Seniority level" countHeader="Listings" />
                )}
              </section>

              <section className="card p-5 sm:p-6">
                <div className="mb-3 flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-soft text-brand"><Building2 size={16} /></span>
                  <div>
                    <h2 className="font-display text-base font-bold text-ink">Employers with the most paid listings</h2>
                    <p className="text-[11px] text-muted">Companies with at least 3 paid listings in this search.</p>
                  </div>
                </div>
                {insights.topEmployers.length === 0 ? (
                  <p className="rounded-xl border border-line bg-soft/40 p-4 text-xs leading-relaxed text-muted">
                    No single employer has 3 or more paid listings in this search yet.
                  </p>
                ) : (
                  <GroupTable groups={insights.topEmployers} labelHeader="Employer" countHeader="Paid listings" />
                )}
              </section>
            </div>

            <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
              <section className="card p-5 sm:p-6">
                <div className="mb-3 flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-soft text-brand"><MapPin size={16} /></span>
                  <div>
                    <h2 className="font-display text-base font-bold text-ink">Top locations</h2>
                    <p className="text-[11px] text-muted">Based on the first part of each listing&apos;s location text; at least 3 paid listings.</p>
                  </div>
                </div>
                {insights.topLocations.length === 0 ? (
                  <p className="rounded-xl border border-line bg-soft/40 p-4 text-xs leading-relaxed text-muted">
                    No location has 3 or more paid listings in this search yet.
                  </p>
                ) : (
                  <GroupTable groups={insights.topLocations} labelHeader="Location" countHeader="Paid listings" />
                )}
              </section>

              <div className="card flex flex-col justify-between gap-4 p-5 sm:p-6">
                <div>
                  <p className="font-display text-base font-bold text-ink">Want to see the listings?</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">Open the matching active jobs, sorted by reported pay.</p>
                </div>
                <div className="space-y-2">
                  <Link href={jobsHref} className="btn btn-primary w-full">Browse matching jobs</Link>
                  {hasFilters && (
                    <button type="button" onClick={clear} className="btn btn-secondary w-full">Clear filters</button>
                  )}
                </div>
              </div>
            </div>

            <div className="card flex items-start gap-3 p-4 text-xs leading-relaxed text-muted sm:p-5">
              <Info size={15} className="mt-0.5 shrink-0 text-brand" />
              <div className="space-y-1">
                <p>{insights.methodology}</p>
                <p>{insights.currencyNote} Listings that do not state pay are excluded from every figure above.</p>
              </div>
            </div>
          </>
        )}
      </>
    );
  }
}
