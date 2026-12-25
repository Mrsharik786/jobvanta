'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight, BadgeDollarSign, BellRing, Bookmark, Check, Clock, ExternalLink, Filter, Globe, GraduationCap, Info, Loader2, Search, ShieldCheck, Sparkles, X,
} from 'lucide-react';
import type { JobSearchResult } from '@/lib/jobs/search';
import {
  NOMAD_CATEGORY_IDS,
  applyNomadCategory,
  nomadAlertName,
  nomadCategoryDefaults,
  nomadQueryString,
  nomadSavedSearchParams,
  companyKey,
  companySlug,
  type NomadCategoryId,
  type NomadFilters,
  type NomadOverview,
  type NomadRemotePreferences,
  type NomadSkillGap,
} from '@/lib/nomad-shared';
import type { NomadPayInsights, NomadPayGroup } from '@/lib/nomad-insights';
import { REMOTE_SCOPE_OPTIONS, remoteRegionLabel, remoteTimeZoneLabel } from '@/lib/remote-prefs';
import { EMPLOYMENT_TYPE_LABELS, cn, formatMoney, timeAgo } from '@/lib/utils';
import { FollowCompanyButton } from './FollowCompanyButton';
import { JobCard } from './JobCard';
import { Alert, EmptyState } from './ui';

const CATEGORY_META: Record<NomadCategoryId, { label: string; short: string; icon: typeof Globe; tone: string }> = {
  all: { label: 'All remote', short: 'Every remote-only role', icon: Globe, tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300' },
  best: { label: 'Best for me', short: 'Ranked for your profile', icon: Sparkles, tone: 'bg-brand-soft text-brand' },
  'high-paying': { label: 'High paying', short: '$70,000+ remote roles', icon: BadgeDollarSign, tone: 'bg-teal-50 text-teal-600 dark:bg-teal-950/50 dark:text-teal-300' },
  entry: { label: 'Entry level', short: 'Start remotely', icon: GraduationCap, tone: 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300' },
  flexible: { label: 'Flexible work', short: 'Part-time, contract, freelance', icon: Clock, tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300' },
  'no-degree': { label: 'No degree needed', short: 'No college degree required', icon: ShieldCheck, tone: 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300' },
};

const TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'FREELANCE', 'INTERNSHIP', 'APPRENTICESHIP', 'TEMPORARY'];
const POSTED = [
  { value: '', label: 'Any time' },
  { value: '1', label: 'Last 24 hours' },
  { value: '7', label: 'Last 7 days' },
  { value: '14', label: 'Last 14 days' },
  { value: '30', label: 'Last 30 days' },
];

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function rangeLabel(min: number | null, max: number | null): string {
  if (min == null && max == null) return '—';
  if (min != null && max != null) return min === max ? formatMoney(min, 'USD') : `${formatMoney(min, 'USD')} – ${formatMoney(max, 'USD')}`;
  return formatMoney(min ?? max, 'USD');
}

function PayTable({ groups, labelHeader }: { groups: NomadPayGroup[]; labelHeader: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[380px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-[11px] font-bold uppercase tracking-wide text-muted">
            <th scope="col" className="py-2 pr-3">{labelHeader}</th>
            <th scope="col" className="py-2 pr-3 text-right">Listings</th>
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

export function NomadCenter({
  initialFilters,
  initialResult,
  overview,
  canMatch,
  signedIn,
  skillGap,
  insights,
  remotePreferences,
  countries,
  followedCompanyKeys = [],
}: {
  initialFilters: NomadFilters;
  initialResult: JobSearchResult;
  overview: NomadOverview;
  canMatch: boolean;
  signedIn: boolean;
  skillGap: NomadSkillGap | null;
  insights: NomadPayInsights;
  remotePreferences: NomadRemotePreferences | null;
  countries: Array<{ value: string; label: string }>;
  followedCompanyKeys?: string[];
}) {
  const [filters, setFilters] = useState<NomadFilters>(initialFilters);
  const [result, setResult] = useState<JobSearchResult>(initialResult);
  const [qText, setQText] = useState(initialFilters.q);
  const [locText, setLocText] = useState(initialFilters.location);
  const [salaryText, setSalaryText] = useState(initialFilters.minSalaryAnnual ? String(initialFilters.minSalaryAnnual) : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saving, setSaving] = useState(false);
  const [alertBusy, setAlertBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const first = useRef(true);
  const seq = useRef(0);

  const scopeCounts = overview.scopeCounts ?? { WORLDWIDE: 0, REGION: 0, COUNTRY: 0, UNKNOWN: 0 };
  const currencies = overview.topCurrencies ?? [];
  const sourceHealth = overview.sourceHealth ?? [];
  const followedSet = new Set(followedCompanyKeys);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const controller = new AbortController();
    const id = ++seq.current;
    setLoading(true);
    setError('');
    const qs = nomadQueryString(filters);
    fetch(`/api/nomad/jobs?${qs}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || 'Could not load remote jobs.');
        if (id === seq.current) setResult(data as JobSearchResult);
      })
      .catch((err) => {
        if (err?.name !== 'AbortError' && id === seq.current) setError(err?.message || 'Could not load remote jobs.');
      })
      .finally(() => {
        if (id === seq.current) setLoading(false);
      });
    try {
      window.history.replaceState(null, '', qs ? `/nomad?${qs}` : '/nomad');
    } catch {
      // ignore history errors
    }
    return () => controller.abort();
  }, [filters]);

  function update(patch: Partial<NomadFilters>) {
    setFilters((prev) => ({ ...prev, ...patch, page: patch.page ?? 1 }));
  }

  function selectCategory(id: NomadCategoryId) {
    if (id === 'best' && !canMatch) return;
    const next = applyNomadCategory(id, {
      q: filters.q,
      location: filters.location,
      company: filters.company,
      scope: filters.scope,
      country: filters.country,
      currency: filters.currency,
      workFrom: filters.workFrom,
      timeZone: filters.timeZone,
      postedDays: filters.postedDays,
      limit: filters.limit,
    });
    setFilters(next);
    setSalaryText(next.minSalaryAnnual ? String(next.minSalaryAnnual) : '');
    setSaveMsg('');
  }

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const parsed = salaryText.trim() === '' ? null : Math.round(Number(salaryText));
    update({
      q: qText.trim(),
      location: locText.trim(),
      minSalaryAnnual: parsed != null && Number.isFinite(parsed) && parsed > 0 ? parsed : null,
    });
  }

  function resetFilters() {
    const next = applyNomadCategory(filters.category, { q: '', location: '', postedDays: null, limit: filters.limit });
    setFilters(next);
    setQText('');
    setLocText('');
    setSalaryText(next.minSalaryAnnual ? String(next.minSalaryAnnual) : '');
    setSaveMsg('');
  }

  const hasRefinements = useMemo(() => {
    const defaults = nomadCategoryDefaults(filters.category);
    return Boolean(
      filters.q ||
        filters.location ||
        filters.company ||
        filters.scope ||
        filters.country ||
        filters.currency ||
        filters.workFrom ||
        filters.timeZone ||
        filters.minSalaryAnnual !== defaults.minSalaryAnnual ||
        !sameList(filters.employmentTypes, defaults.employmentTypes) ||
        !sameList(filters.experienceLevels, defaults.experienceLevels) ||
        !sameList(filters.education, defaults.education) ||
        filters.sort !== defaults.sort,
    );
  }, [filters]);

  const loginHref = useMemo(() => {
    const qs = nomadQueryString(filters);
    return `/login?next=${encodeURIComponent(qs ? `/nomad?${qs}` : '/nomad')}`;
  }, [filters]);

  function toggleSavePanel() {
    if (!signedIn) return;
    if (!saveOpen) {
      const base = filters.category === 'all' ? 'Remote jobs' : `Remote · ${CATEGORY_META[filters.category].label}`;
      const parts = [base];
      if (filters.q) parts.push(filters.q);
      if (filters.company) parts.push(`at ${filters.company}`);
      if (filters.location) parts.push(`in ${filters.location}`);
      setSaveName(parts.join(' ').slice(0, 80));
      setSaveError('');
      setSaveMsg('');
    }
    setSaveOpen((open) => !open);
  }

  async function saveSearch(e: React.FormEvent) {
    e.preventDefault();
    const name = saveName.trim();
    if (!name) {
      setSaveError('Enter a name for this remote search.');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const res = await fetch('/api/saved-searches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, params: nomadSavedSearchParams(filters), alertsEnabled: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) throw new Error('Sign in to save searches.');
      if (!res.ok) throw new Error(data?.error || 'Could not save this remote search.');
      setSaveOpen(false);
      setSaveMsg(`Saved “${data.search?.name ?? name}”. New remote jobs that match it will trigger an alert.`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save this remote search.');
    } finally {
      setSaving(false);
    }
  }

  async function createAlert() {
    if (!signedIn || alertBusy) return;
    setAlertBusy(true);
    setSaveError('');
    setSaveMsg('');
    try {
      const name = nomadAlertName(filters);
      const res = await fetch('/api/saved-searches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, params: nomadSavedSearchParams(filters), alertsEnabled: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) throw new Error('Your session ended. Sign in again to create alerts.');
      if (!res.ok) throw new Error(data?.error || 'Could not create this alert.');
      setSaveMsg(`Alert created for “${data.search?.name ?? name}”. You will get a notification when newly discovered remote jobs match it.`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not create this alert.');
    } finally {
      setAlertBusy(false);
    }
  }

  const medianPay =
    overview.medianMin != null && overview.medianMax != null ? `${formatMoney(overview.medianMin)} – ${formatMoney(overview.medianMax)}` : null;
  const payShare = overview.remoteActive > 0 ? Math.round((overview.withPay / overview.remoteActive) * 100) : 0;
  const typeSelectValue = filters.employmentTypes.length === 1 ? filters.employmentTypes[0] : filters.employmentTypes.length > 1 ? '__multi' : '';
  const currencyOptions = Array.from(new Set([...currencies.map((c) => c.currency), ...(filters.currency ? [filters.currency] : [])]));
  const comparison = insights.comparison;

  return (
    <div>
      {/* Hero and remote stats */}
      <section className="relative mb-7 overflow-hidden rounded-3xl border border-line bg-card p-6 shadow-soft sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-emerald-400/10 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 right-1/3 h-56 w-56 rounded-full bg-brand-500/10 blur-3xl" aria-hidden />
        <div className="relative">
          <span className="badge bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Globe size={13} /> Remote only
          </span>
          <h2 className="mt-3 font-display text-2xl font-extrabold leading-tight tracking-[-0.03em] text-ink sm:text-[2rem]">
            Work from anywhere. <span className="gradient-text">Welcome to the Nomad Center.</span>
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            Every role here is marked remote by its source. There are no hybrid or on-site listings in this section. Filter by region text, remote eligibility, pay, country, currency, and remote-work categories that fit your lifestyle.
          </p>
          {!signedIn && (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              This page is open to everyone. <Link href={loginHref} className="font-bold text-brand hover:underline">Sign in</Link> or{' '}
              <Link href="/register" className="font-bold text-brand hover:underline">create a free account</Link> to unlock match scores, alerts, saved searches, and your remote skills gap.
            </p>
          )}
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-line bg-soft/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Live remote jobs</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-ink">{overview.remoteActive.toLocaleString()}</p>
              <p className="mt-0.5 text-[11px] text-muted">{overview.remoteSharePct}% of all active jobs</p>
            </div>
            <div className="rounded-2xl border border-line bg-soft/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">New this week</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-ink">{overview.newThisWeek.toLocaleString()}</p>
              <p className="mt-0.5 text-[11px] text-muted">{overview.newToday ?? 0} in last 24h · last 7 days</p>
            </div>
            <div className="rounded-2xl border border-line bg-soft/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Remote roles with pay</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-ink">{overview.withPay.toLocaleString()}</p>
              <p className="mt-0.5 text-[11px] text-muted">{payShare}% of remote listings state a pay range</p>
            </div>
            <div className="rounded-2xl border border-line bg-soft/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Median remote pay</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-ink">{medianPay ?? 'Not stated'}</p>
              <p className="mt-0.5 text-[11px] text-muted">{medianPay ? 'per year in USD, from remote listings with stated pay' : 'no remote listings with stated pay yet'}</p>
            </div>
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1"><Clock size={12} /> Last checked {overview.lastUpdatedAt ? timeAgo(overview.lastUpdatedAt) : 'not yet'}</span>
            <span>·</span>
            <span>Automatic updater adds new jobs when feeds change</span>
            <span>·</span>
            <Link href="/nomad/weekly" className="font-bold text-brand hover:underline">New remote jobs this week →</Link>
            {signedIn && (
              <>
                <span>·</span>
                <Link href="/nomad/following" className="font-bold text-brand hover:underline">Followed companies →</Link>
              </>
            )}
          </p>
        </div>
      </section>

      {/* Remote categories */}
      <section className="mb-6" aria-label="Nomad Center categories">
        <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 xl:grid-cols-6">
          {NOMAD_CATEGORY_IDS.map((id) => {
            const meta = CATEGORY_META[id];
            const Icon = meta.icon;
            const active = filters.category === id;
            const locked = id === 'best' && !canMatch;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectCategory(id)}
                disabled={locked}
                aria-pressed={active}
                title={locked ? (signedIn ? 'Add skills or a resume to unlock Best for me' : 'Sign in and add a resume to unlock Best for me') : meta.short}
                className={cn(
                  'flex min-w-[172px] cursor-pointer items-center gap-3 rounded-2xl border p-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-60',
                  active ? 'border-brand bg-brand-soft shadow-sm' : 'border-line bg-card hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-soft',
                )}
              >
                <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl', meta.tone)}>
                  <Icon size={17} />
                </span>
                <span className="min-w-0">
                  <span className={cn('block truncate text-xs font-bold', active ? 'text-brand' : 'text-ink')}>{meta.label}</span>
                  <span className="block truncate text-[11px] text-muted">{locked ? (signedIn ? 'Add resume to unlock' : 'Sign in to unlock') : meta.short}</span>
                </span>
              </button>
            );
          })}
        </div>
        {!canMatch && (
          <p className="mt-2 text-xs text-muted">
            {signedIn ? (
              <>
                Add skills or a resume in{' '}
                <Link href="/resume" className="font-bold text-brand hover:underline">Resume</Link>{' '}
                to unlock the Best for me category and match scores.
              </>
            ) : (
              <>
                <Link href={loginHref} className="font-bold text-brand hover:underline">Sign in</Link>{' '}
                and add skills or a resume to unlock Best for me, match scores, and remote alerts.
              </>
            )}
          </p>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {/* Remote-only search form */}
          <form onSubmit={submitSearch} className="card mb-5 p-4" aria-label="Search remote jobs">
            <div className="grid gap-3 md:grid-cols-[1fr_0.8fr_auto]">
              <div>
                <label htmlFor="nomad-q" className="sr-only">Remote job title, skill, or company</label>
                <div className="relative">
                  <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    id="nomad-q"
                    className="input pl-10"
                    placeholder="Remote job title, skill, or company"
                    value={qText}
                    onChange={(e) => setQText(e.target.value)}
                    maxLength={120}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="nomad-location" className="sr-only">Region text in the listing</label>
                <input
                  id="nomad-location"
                  className="input"
                  placeholder="Region text, e.g. US, Europe, Worldwide"
                  value={locText}
                  onChange={(e) => setLocText(e.target.value)}
                  maxLength={100}
                />
              </div>
              <button type="submit" className="btn btn-primary">Search remote jobs</button>
            </div>

            {filters.company && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="chip chip-active">
                  Company: {filters.company}
                  <button type="button" onClick={() => update({ company: '' })} aria-label={`Clear company filter ${filters.company}`} className="ml-1 cursor-pointer rounded-full p-0.5 hover:bg-black/10">
                    <X size={11} />
                  </button>
                </span>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="nomad-type" className="text-[11px] font-semibold text-muted">Employment type</label>
                <select
                  id="nomad-type"
                  className="select mt-1 w-auto py-2 text-xs"
                  value={typeSelectValue}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === '__multi') return;
                    update({ employmentTypes: value ? [value] : [] });
                  }}
                >
                  <option value="">Any type</option>
                  {TYPES.map((type) => (
                    <option key={type} value={type}>{EMPLOYMENT_TYPE_LABELS[type] ?? type}</option>
                  ))}
                  {filters.employmentTypes.length > 1 && <option value="__multi">Multiple selected ({filters.employmentTypes.length})</option>}
                </select>
              </div>
              <div>
                <label htmlFor="nomad-scope" className="text-[11px] font-semibold text-muted">Remote eligibility</label>
                <select
                  id="nomad-scope"
                  className="select mt-1 w-auto py-2 text-xs"
                  value={filters.scope}
                  onChange={(e) => update({ scope: e.target.value as NomadFilters['scope'] })}
                >
                  {REMOTE_SCOPE_OPTIONS.map((option) => (
                    <option key={option.value || 'any'} value={option.value}>
                      {option.value ? `${option.label} (${scopeCounts[option.value] ?? 0})` : option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="nomad-country" className="text-[11px] font-semibold text-muted">Country in listing</label>
                <select id="nomad-country" className="select mt-1 w-auto py-2 text-xs" value={filters.country} onChange={(e) => update({ country: e.target.value })}>
                  <option value="">Any country</option>
                  {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="nomad-workfrom" className="text-[11px] font-semibold text-muted">Work from my country</label>
                <select id="nomad-workfrom" className="select mt-1 w-auto py-2 text-xs" value={filters.workFrom} onChange={(e) => update({ workFrom: e.target.value })} title="Keep worldwide jobs, jobs open to your country or region, and jobs that do not state a region.">
                  <option value="">Any country</option>
                  {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="nomad-currency" className="text-[11px] font-semibold text-muted">Pay currency</label>
                <select id="nomad-currency" className="select mt-1 w-auto py-2 text-xs" value={filters.currency} onChange={(e) => update({ currency: e.target.value })}>
                  <option value="">Any currency</option>
                  {currencyOptions.map((currency) => (
                    <option key={currency} value={currency}>{currency}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="nomad-salary" className="text-[11px] font-semibold text-muted">Minimum yearly pay (USD)</label>
                <input
                  id="nomad-salary"
                  type="number"
                  min={0}
                  step={1000}
                  inputMode="numeric"
                  className="input mt-1 w-36 py-2 text-xs"
                  placeholder="e.g. 60000"
                  value={salaryText}
                  onChange={(e) => setSalaryText(e.target.value)}
                  onBlur={() => {
                    const parsed = salaryText.trim() === '' ? null : Math.round(Number(salaryText));
                    update({ minSalaryAnnual: parsed != null && Number.isFinite(parsed) && parsed > 0 ? parsed : null });
                  }}
                />
              </div>
              <div>
                <label htmlFor="nomad-posted" className="text-[11px] font-semibold text-muted">Date posted</label>
                <select
                  id="nomad-posted"
                  className="select mt-1 w-auto py-2 text-xs"
                  value={filters.postedDays ? String(filters.postedDays) : ''}
                  onChange={(e) => update({ postedDays: e.target.value ? Number(e.target.value) : null })}
                >
                  {POSTED.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="nomad-sort" className="text-[11px] font-semibold text-muted">Sort</label>
                <select id="nomad-sort" className="select mt-1 w-auto py-2 text-xs" value={filters.sort} onChange={(e) => update({ sort: e.target.value as NomadFilters['sort'] })}>
                  <option value="recent">Most recent</option>
                  <option value="match">Best match</option>
                  <option value="salary">Highest salary</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted">Time zone overlap</label>
                {signedIn && remotePreferences?.remoteTimeZone ? (
                  <button
                    type="button"
                    onClick={() => update({ timeZone: filters.timeZone ? '' : remotePreferences.remoteTimeZone })}
                    aria-pressed={Boolean(filters.timeZone)}
                    title={`Show listings that mention a time zone within 2 hours of ${remoteTimeZoneLabel(remotePreferences.remoteTimeZone)}`}
                    className={cn(
                      'mt-1 inline-flex h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors',
                      filters.timeZone ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-card text-muted hover:text-brand',
                    )}
                  >
                    {filters.timeZone ? <Check size={13} /> : <Clock size={13} />} Near {remoteTimeZoneLabel(remotePreferences.remoteTimeZone)}
                  </button>
                ) : signedIn ? (
                  <Link href="/settings" className="mt-1 inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-xs font-semibold text-brand hover:underline">
                    <Clock size={13} /> Set your time zone
                  </Link>
                ) : (
                  <Link href={loginHref} className="mt-1 inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-xs font-semibold text-brand hover:underline">
                    <Clock size={13} /> Sign in to use
                  </Link>
                )}
              </div>
              {hasRefinements && (
                <button type="button" onClick={resetFilters} className="btn btn-ghost btn-sm ml-auto text-brand">
                  <X size={13} /> Reset filters
                </button>
              )}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Region text looks at the location written in each listing. Remote eligibility is read from the listing location and text: Worldwide, Region limited, Country only, or Region not stated. Work from my country keeps worldwide listings, listings open to your country or region, and listings that do not state a region; it never claims a job accepts you unless the listing says so. Time zone overlap shows listings that mention a time zone within 2 hours of yours. Each job page shows the exact words behind its label. Always check the job page before you apply.
            </p>
          </form>

          {saveOpen && signedIn && (
            <form onSubmit={saveSearch} id="nomad-save-panel" className="card mb-5 p-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                  <Bookmark size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <label htmlFor="nomad-save-name" className="label text-sm">Remote search name</label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      id="nomad-save-name"
                      className="input min-w-0 flex-1 py-2 text-sm"
                      value={saveName}
                      onChange={(e) => setSaveName(e.target.value)}
                      maxLength={80}
                      placeholder="e.g. Remote writing jobs in Europe"
                    />
                    <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !saveName.trim()}>
                      {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save remote search
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSaveOpen(false)}>
                      <X size={14} /> Cancel
                    </button>
                  </div>
                  <p className="hint">Saves this remote-only search with every filter you set. JOBVANTA alerts you when newly discovered remote listings match it. You can turn alerts off any time in Saved Searches.</p>
                  {saveError && <Alert tone="error" className="mt-3">{saveError}</Alert>}
                </div>
              </div>
            </form>
          )}
          {saveMsg && (
            <div aria-live="polite">
              <Alert tone="success" className="mb-4">
                {saveMsg}{' '}
                <Link href="/searches" className="font-bold underline">View saved searches</Link>
              </Alert>
            </div>
          )}
          {!saveOpen && saveError && <Alert tone="error" className="mb-4">{saveError}</Alert>}

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-ink" aria-live="polite">
                {loading ? 'Updating remote jobs…' : `${result.total.toLocaleString()} remote job${result.total === 1 ? '' : 's'} found`}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {result.profileUsed ? 'Remote-only results. Match scores are estimates from your profile.' : 'Remote-only results. Add your resume to unlock match scores.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {signedIn ? (
                <>
                  <button type="button" onClick={createAlert} disabled={alertBusy} className="btn btn-primary btn-sm" title={`Create an alert for: ${nomadAlertName(filters)}`}>
                    {alertBusy ? <Loader2 size={14} className="animate-spin" /> : <BellRing size={14} />} Create alert
                  </button>
                  <button type="button" onClick={toggleSavePanel} className="btn btn-secondary btn-sm" aria-expanded={saveOpen} aria-controls="nomad-save-panel">
                    <Bookmark size={14} /> Save this remote search
                  </button>
                  <Link href="/searches" className="text-xs font-bold text-brand hover:underline">Saved searches</Link>
                </>
              ) : (
                <Link href={loginHref} className="btn btn-primary btn-sm">
                  <BellRing size={14} /> Sign in to get alerts
                </Link>
              )}
              {loading && <Loader2 size={16} className="animate-spin text-brand" />}
            </div>
          </div>

          {error && <Alert tone="error" className="mb-4">{error}</Alert>}

          {result.jobs.length > 0 ? (
            <>
              <div className="stagger grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {result.jobs.map((job) => <JobCard key={job.id} job={job} workFrom={filters.workFrom} />)}
              </div>
              {result.pages > 1 && (
                <nav className="mt-8 flex flex-wrap items-center justify-center gap-1.5" aria-label="Pagination">
                  <button type="button" disabled={result.page <= 1 || loading} onClick={() => update({ page: result.page - 1 })} className="btn btn-secondary btn-sm">
                    ← Previous
                  </button>
                  {Array.from({ length: result.pages }, (_, i) => i + 1)
                    .filter((n) => n === 1 || n === result.pages || Math.abs(n - result.page) <= 1)
                    .map((n, idx, arr) => (
                      <span key={n} className="flex items-center gap-1.5">
                        {idx > 0 && n - arr[idx - 1]! > 1 && <span className="px-1 text-xs text-muted">…</span>}
                        <button
                          type="button"
                          onClick={() => update({ page: n })}
                          aria-current={n === result.page ? 'page' : undefined}
                          className={`grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-xs font-bold transition-colors ${n === result.page ? 'bg-brand text-white' : 'border border-line bg-card text-muted hover:text-ink'}`}
                        >
                          {n}
                        </button>
                      </span>
                    ))}
                  <button type="button" disabled={result.page >= result.pages || loading} onClick={() => update({ page: result.page + 1 })} className="btn btn-secondary btn-sm">
                    Next →
                  </button>
                </nav>
              )}
            </>
          ) : (
            !loading && (
              <EmptyState
                icon={Filter}
                title="No remote jobs match these filters"
                description="Try removing a filter, using broader region text, or choosing another remote category. New remote roles arrive as sources refresh."
                action={
                  <button type="button" onClick={resetFilters} className="btn btn-primary btn-sm">
                    <X size={14} /> Reset filters
                  </button>
                }
              />
            )
          )}
        </div>

        {/* Remote-work sidebar */}
        <aside className="space-y-5">
          <div className="card p-5">
            <h3 className="font-display text-sm font-bold text-ink">Remote-hiring companies</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">From active remote listings. Choose a company to show only its remote roles.</p>
            {overview.topCompanies.length === 0 ? (
              <p className="mt-2 text-xs text-muted">No remote listings yet.</p>
            ) : (
              <ul className="mt-3 space-y-1">
                {overview.topCompanies.map((company) => {
                  const active = filters.company === company.name;
                  return (
                    <li key={company.name} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => update({ company: active ? '' : company.name })}
                        aria-pressed={active}
                        title={`Show only remote roles at ${company.name}`}
                        className={cn(
                          'flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                          active ? 'bg-brand-soft text-brand' : 'hover:bg-soft',
                        )}
                      >
                        <span className={cn('truncate font-medium', active ? 'text-brand' : 'text-ink')}>{company.name}</span>
                        <span className="shrink-0 rounded-md bg-soft px-1.5 py-0.5 text-[10px] font-semibold text-muted">{company.count}</span>
                      </button>
                      <Link
                        href={`/nomad/companies/${companySlug(company.name)}`}
                        aria-label={`Open ${company.name} remote company page`}
                        title="Remote company page"
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-line bg-card text-muted transition-colors hover:text-brand"
                      >
                        <ExternalLink size={12} />
                      </Link>
                      <FollowCompanyButton
                        companyName={company.name}
                        initialFollowed={followedSet.has(companyKey(company.name))}
                        signedIn={signedIn}
                        compact
                        loginHref={loginHref}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="card p-5">
            <h3 className="font-display text-sm font-bold text-ink">Top skills in remote roles</h3>
            {overview.topSkills.length === 0 ? (
              <p className="mt-2 text-xs text-muted">Skills appear here as remote listings are discovered.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {overview.topSkills.map((item) => (
                  <span key={item.skill} className="rounded-md bg-soft px-2 py-0.5 text-[11px] font-medium text-muted">
                    {item.skill} <span className="opacity-70">· {item.count}</span>
                  </span>
                ))}
              </div>
            )}
            <Link href="/skills" className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
              Build your skill plan →
            </Link>
          </div>

          <div className="card p-5">
            <h3 className="font-display text-sm font-bold text-ink">Your remote skills gap</h3>
            {!signedIn ? (
              <>
                <p className="mt-2 text-xs leading-relaxed text-muted">Sign in to compare your skills with the skills that remote listings ask for most.</p>
                <Link href={loginHref} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
                  Sign in to see your gap →
                </Link>
              </>
            ) : !skillGap || !skillGap.hasSkills ? (
              <>
                <p className="mt-2 text-xs leading-relaxed text-muted">Add skills or a resume to see which remote skills you already have and which to build.</p>
                <Link href="/resume" className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
                  Add your skills →
                </Link>
              </>
            ) : skillGap.total === 0 ? (
              <p className="mt-2 text-xs text-muted">Not enough remote skill data yet. Check back after more remote listings arrive.</p>
            ) : (
              <>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  You have <strong className="font-bold text-ink">{skillGap.covered}</strong> of the <strong className="font-bold text-ink">{skillGap.total}</strong> top remote skills in your profile ({skillGap.coveragePct}%).
                </p>
                {skillGap.matched.length > 0 && (
                  <div className="mt-3">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-muted">You have</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {skillGap.matched.map((item) => (
                        <span key={item.skill} className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {item.skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {skillGap.missing.length > 0 && (
                  <div className="mt-3">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Skills to add</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {skillGap.missing.map((item) => (
                        <span key={item.skill} className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                          {item.skill} <span className="opacity-70">· {item.count}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <p className="mt-2 text-[11px] leading-relaxed text-muted">Based on the top remote skills in active listings and the skills in your profile. Add any you have in Settings or Resume.</p>
                <Link href="/skills" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
                  Build your skill plan →
                </Link>
              </>
            )}
          </div>

          {signedIn && remotePreferences && (
            <div className="card p-5">
              <h3 className="font-display text-sm font-bold text-ink">Your remote setup</h3>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted">Remote-only roles</dt>
                  <dd className="font-semibold text-ink">{remotePreferences.remoteOnly ? 'On' : 'Off'}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted">Remote region</dt>
                  <dd className="truncate font-semibold text-ink">{remoteRegionLabel(remotePreferences.remoteRegion) || 'Not set'}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted">Time zone</dt>
                  <dd className="font-semibold text-ink">{remoteTimeZoneLabel(remotePreferences.remoteTimeZone) || 'Not set'}</dd>
                </div>
              </dl>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">Used in match scores and the time zone overlap filter. Remote region checks the listing text; time zone overlap shows listings that mention a time zone within 2 hours of yours.</p>
              <Link href="/settings" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
                Edit in Settings →
              </Link>
            </div>
          )}

          <div className="card p-5">
            <h3 className="font-display text-sm font-bold text-ink">Remote roles by source</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">Active remote listings per source and the last sync check.</p>
            {sourceHealth.length === 0 ? (
              <p className="mt-2 text-xs text-muted">No remote listings yet.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {sourceHealth.map((source) => (
                  <li key={source.source} className="text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-muted">{source.name || source.source}</span>
                      <span className="shrink-0 font-semibold text-ink">{source.count}</span>
                    </div>
                    <p className={cn('mt-0.5 flex items-center gap-1 text-[10px]', source.stale ? 'text-amber-600 dark:text-amber-400' : 'text-muted')}>
                      {source.stale && <Info size={10} />}
                      {source.lastStatus === 'FAILED'
                        ? 'Last sync failed'
                        : source.lastRunAt
                          ? `Checked ${timeAgo(source.lastRunAt)}`
                          : 'Not synced yet'}
                      {source.stale && source.lastRunAt && source.lastStatus !== 'FAILED' ? ' · may be out of date' : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-900/70 dark:bg-emerald-950/20">
            <span className="mb-2 inline-grid h-9 w-9 place-items-center rounded-xl bg-emerald-600 text-white">
              <Globe size={17} />
            </span>
            <h3 className="font-display text-sm font-bold text-ink">Remote-only promise</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Every listing in the Nomad Center is marked remote by its source. Remote eligibility labels come only from the listing location and text. A remote listing can still name a hiring region, country, or time zone. Check the job page and the company site before you apply.
            </p>
          </div>

          <div className="card p-5">
            <p className="font-display text-sm font-bold text-ink">Nomad toolkit</p>
            <div className="mt-2 space-y-1.5 text-xs">
              <Link href="/nomad/weekly" className="block font-semibold text-brand hover:underline">New remote jobs this week →</Link>
              {signedIn ? (
                <Link href="/nomad/following" className="block font-semibold text-brand hover:underline">Followed companies →</Link>
              ) : (
                <Link href={loginHref} className="block font-semibold text-brand hover:underline">Sign in to follow companies →</Link>
              )}
              <a href="#nomad-pay" className="block font-semibold text-brand hover:underline">Remote pay insights →</a>
              <Link href="/insights" className="block font-semibold text-brand hover:underline">Pay insights →</Link>
              <Link href="/applications" className="block font-semibold text-brand hover:underline">Track applications →</Link>
              <Link href="/resume" className="block font-semibold text-brand hover:underline">Keep your resume ready →</Link>
            </div>
          </div>
        </aside>
      </div>

      {/* Remote pay insights */}
      <section id="nomad-pay" className="card mt-8 scroll-mt-24 p-5 sm:p-6" aria-label="Remote pay insights">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">Remote pay insights</p>
            <h2 className="mt-1 font-display text-xl font-extrabold tracking-tight text-ink">What remote roles pay, from real listings</h2>
          </div>
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted sm:max-w-md">
            <Info size={13} className="mt-0.5 shrink-0 text-brand" /> Only active remote listings that state pay are counted. No pay is estimated.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-line bg-soft/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Median remote pay range</p>
            <p className="mt-1 font-display text-lg font-extrabold text-ink">{rangeLabel(insights.medianMin, insights.medianMax)}</p>
            <p className="mt-0.5 text-[11px] text-muted">{insights.remotePaid.toLocaleString()} of {insights.remoteTotal.toLocaleString()} remote listings state pay ({insights.coveragePct}%)</p>
          </div>
          <div className="rounded-2xl border border-line bg-soft/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Hourly-paid remote roles</p>
            <p className="mt-1 font-display text-lg font-extrabold text-ink">
              {insights.hourlyMedianUsd != null ? `${formatMoney(insights.hourlyMedianUsd)} / hr` : 'Not stated'}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">{insights.hourlyCount.toLocaleString()} hourly listing{insights.hourlyCount === 1 ? '' : 's'} · median USD equivalent</p>
          </div>
          <div className="rounded-2xl border border-line bg-soft/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Yearly-paid remote roles</p>
            <p className="mt-1 font-display text-lg font-extrabold text-ink">
              {insights.yearlyMedianUsd != null ? formatMoney(insights.yearlyMedianUsd) : 'Not stated'}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">{insights.yearlyCount.toLocaleString()} yearly listing{insights.yearlyCount === 1 ? '' : 's'} · median per year in USD</p>
          </div>
          <div className="rounded-2xl border border-line bg-soft/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Remote vs on-site pay</p>
            <p className="mt-1 font-display text-lg font-extrabold text-ink">
              {comparison.differencePct != null ? `${comparison.differencePct > 0 ? '+' : ''}${comparison.differencePct}% remote` : 'Not enough data'}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              {comparison.onSiteMedianMid != null
                ? `Remote median ${formatMoney(insights.medianMid)} vs on-site median ${formatMoney(comparison.onSiteMedianMid)} (${comparison.onSitePaid.toLocaleString()} on-site listing${comparison.onSitePaid === 1 ? '' : 's'} with pay)`
                : 'No active on-site listings with stated pay to compare yet.'}
            </p>
          </div>
        </div>

        {insights.byLevel.length > 0 || insights.byRole.length > 0 ? (
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            {insights.byLevel.length > 0 && (
              <div>
                <h3 className="mb-2 font-display text-sm font-bold text-ink">Remote pay by experience level</h3>
                <PayTable groups={insights.byLevel} labelHeader="Experience level" />
              </div>
            )}
            {insights.byRole.length > 0 && (
              <div>
                <h3 className="mb-2 font-display text-sm font-bold text-ink">Remote pay by role</h3>
                <PayTable groups={insights.byRole} labelHeader="Role category" />
              </div>
            )}
          </div>
        ) : (
          <p className="mt-5 text-xs text-muted">Pay by level and role appears here when at least two remote listings in a group state pay.</p>
        )}

        {((insights.byScope ?? []).length > 0 || (insights.byCountry ?? []).length > 0) && (
          <div className="mt-6 grid gap-6 border-t border-line pt-5 lg:grid-cols-2">
            {(insights.byScope ?? []).length > 0 && (
              <div>
                <h3 className="mb-2 font-display text-sm font-bold text-ink">Remote pay by eligibility</h3>
                <PayTable groups={insights.byScope ?? []} labelHeader="Remote eligibility" />
              </div>
            )}
            {(insights.byCountry ?? []).length > 0 && (
              <div>
                <h3 className="mb-2 font-display text-sm font-bold text-ink">Remote pay by country in listing</h3>
                <PayTable groups={insights.byCountry ?? []} labelHeader="Country in listing" />
              </div>
            )}
          </div>
        )}

        <p className="mt-4 text-[11px] leading-relaxed text-muted">{insights.methodology} Hourly USD equivalent is the annual USD midpoint divided by 2,080 hours. Pay figures are converted with fixed exchange rates for comparison; each listing keeps its original currency.</p>
      </section>
    </div>
  );
}
