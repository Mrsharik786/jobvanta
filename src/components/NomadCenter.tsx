'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BadgeDollarSign, Bookmark, Check, Clock, Filter, Globe, GraduationCap, Loader2, Search, ShieldCheck, Sparkles, X,
} from 'lucide-react';
import type { JobSearchResult } from '@/lib/jobs/search';
import {
  NOMAD_CATEGORY_IDS,
  applyNomadCategory,
  nomadCategoryDefaults,
  nomadQueryString,
  type NomadCategoryId,
  type NomadFilters,
  type NomadOverview,
} from '@/lib/nomad-shared';
import { EMPLOYMENT_TYPE_LABELS, cn, formatMoney } from '@/lib/utils';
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

export function NomadCenter({
  initialFilters,
  initialResult,
  overview,
  canMatch,
}: {
  initialFilters: NomadFilters;
  initialResult: JobSearchResult;
  overview: NomadOverview;
  canMatch: boolean;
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
  const [saveError, setSaveError] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const first = useRef(true);
  const seq = useRef(0);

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
    const next = applyNomadCategory(id, { q: filters.q, location: filters.location, postedDays: filters.postedDays, limit: filters.limit });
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
        filters.minSalaryAnnual !== defaults.minSalaryAnnual ||
        !sameList(filters.employmentTypes, defaults.employmentTypes) ||
        !sameList(filters.experienceLevels, defaults.experienceLevels) ||
        !sameList(filters.education, defaults.education) ||
        filters.sort !== defaults.sort,
    );
  }, [filters]);

  function toggleSavePanel() {
    if (!saveOpen) {
      const base = filters.category === 'all' ? 'Remote jobs' : `Remote · ${CATEGORY_META[filters.category].label}`;
      const parts = [base];
      if (filters.q) parts.push(filters.q);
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
        body: JSON.stringify({
          name,
          params: {
            q: filters.q ?? '',
            location: filters.location ?? '',
            workplace: 'REMOTE',
            employmentTypes: filters.employmentTypes ?? [],
            experienceLevels: filters.experienceLevels ?? [],
            education: filters.education ?? [],
            industries: [],
            source: '',
            country: '',
            currency: '',
            minSalaryAnnual: filters.minSalaryAnnual ?? null,
            postedDays: filters.postedDays ?? null,
            sort: filters.sort ?? 'recent',
            category: '',
          },
        }),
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

  const medianPay =
    overview.medianMin != null && overview.medianMax != null ? `${formatMoney(overview.medianMin)} – ${formatMoney(overview.medianMax)}` : null;
  const payShare = overview.remoteActive > 0 ? Math.round((overview.withPay / overview.remoteActive) * 100) : 0;
  const typeSelectValue = filters.employmentTypes.length === 1 ? filters.employmentTypes[0] : filters.employmentTypes.length > 1 ? '__multi' : '';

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
            Every role here is marked remote by its source. There are no hybrid or on-site listings in this section. Filter by region text, pay, employment type, and remote-work categories that fit your lifestyle.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-line bg-soft/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Live remote jobs</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-ink">{overview.remoteActive.toLocaleString()}</p>
              <p className="mt-0.5 text-[11px] text-muted">{overview.remoteSharePct}% of all active jobs</p>
            </div>
            <div className="rounded-2xl border border-line bg-soft/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">New this week</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-ink">{overview.newThisWeek.toLocaleString()}</p>
              <p className="mt-0.5 text-[11px] text-muted">remote listings discovered in the last 7 days</p>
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
                title={locked ? 'Add skills or a resume to unlock Best for me' : meta.short}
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
                  <span className="block truncate text-[11px] text-muted">{locked ? 'Add resume to unlock' : meta.short}</span>
                </span>
              </button>
            );
          })}
        </div>
        {!canMatch && (
          <p className="mt-2 text-xs text-muted">
            Add skills or a resume in{' '}
            <Link href="/resume" className="font-bold text-brand hover:underline">
              Resume
            </Link>{' '}
            to unlock the Best for me category and match scores.
          </p>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {/* Remote-only search form */}
          <form onSubmit={submitSearch} className="card mb-5 p-4" aria-label="Search remote jobs">
            <div className="grid gap-3 md:grid-cols-[1fr_0.8fr_auto]">
              <div>
                <label htmlFor="nomad-q" className="sr-only">
                  Remote job title, skill, or company
                </label>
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
                <label htmlFor="nomad-location" className="sr-only">
                  Region text in the listing
                </label>
                <input
                  id="nomad-location"
                  className="input"
                  placeholder="Region text, e.g. US, Europe, Worldwide"
                  value={locText}
                  onChange={(e) => setLocText(e.target.value)}
                  maxLength={100}
                />
              </div>
              <button type="submit" className="btn btn-primary">
                Search remote jobs
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="nomad-type" className="text-[11px] font-semibold text-muted">
                  Employment type
                </label>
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
                    <option key={type} value={type}>
                      {EMPLOYMENT_TYPE_LABELS[type] ?? type}
                    </option>
                  ))}
                  {filters.employmentTypes.length > 1 && <option value="__multi">Multiple selected ({filters.employmentTypes.length})</option>}
                </select>
              </div>
              <div>
                <label htmlFor="nomad-salary" className="text-[11px] font-semibold text-muted">
                  Minimum yearly pay (USD)
                </label>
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
                <label htmlFor="nomad-posted" className="text-[11px] font-semibold text-muted">
                  Date posted
                </label>
                <select
                  id="nomad-posted"
                  className="select mt-1 w-auto py-2 text-xs"
                  value={filters.postedDays ? String(filters.postedDays) : ''}
                  onChange={(e) => update({ postedDays: e.target.value ? Number(e.target.value) : null })}
                >
                  {POSTED.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="nomad-sort" className="text-[11px] font-semibold text-muted">
                  Sort
                </label>
                <select
                  id="nomad-sort"
                  className="select mt-1 w-auto py-2 text-xs"
                  value={filters.sort}
                  onChange={(e) => update({ sort: e.target.value as NomadFilters['sort'] })}
                >
                  <option value="recent">Most recent</option>
                  <option value="match">Best match</option>
                  <option value="salary">Highest salary</option>
                </select>
              </div>
              {hasRefinements && (
                <button type="button" onClick={resetFilters} className="btn btn-ghost btn-sm ml-auto text-brand">
                  <X size={13} /> Reset filters
                </button>
              )}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Region text looks at the location written in each listing. Many remote roles say &quot;Remote&quot; or name the countries they hire in, so try terms like US, Europe, or Worldwide.
            </p>
          </form>

          {saveOpen && (
            <form onSubmit={saveSearch} id="nomad-save-panel" className="card mb-5 p-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                  <Bookmark size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <label htmlFor="nomad-save-name" className="label text-sm">
                    Remote search name
                  </label>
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
                  <p className="hint">Saves this remote-only search. JOBVANTA alerts you when newly discovered remote listings match it. You can turn alerts off any time in Saved Searches.</p>
                  {saveError && (
                    <Alert tone="error" className="mt-3">
                      {saveError}
                    </Alert>
                  )}
                </div>
              </div>
            </form>
          )}
          {saveMsg && (
            <div aria-live="polite">
              <Alert tone="success" className="mb-4">
                {saveMsg}{' '}
                <Link href="/searches" className="font-bold underline">
                  View saved searches
                </Link>
              </Alert>
            </div>
          )}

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
              <button type="button" onClick={toggleSavePanel} className="btn btn-secondary btn-sm" aria-expanded={saveOpen} aria-controls="nomad-save-panel">
                <Bookmark size={14} /> Save this remote search
              </button>
              <Link href="/searches" className="text-xs font-bold text-brand hover:underline">
                Saved searches
              </Link>
              {loading && <Loader2 size={16} className="animate-spin text-brand" />}
            </div>
          </div>

          {error && <Alert tone="error" className="mb-4">{error}</Alert>}

          {result.jobs.length > 0 ? (
            <>
              <div className="stagger grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {result.jobs.map((job) => (
                  <JobCard key={job.id} job={job} />
                ))}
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
            <h3 className="font-display text-sm font-bold text-ink">Top remote employers</h3>
            {overview.topCompanies.length === 0 ? (
              <p className="mt-2 text-xs text-muted">No remote listings yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {overview.topCompanies.map((company) => (
                  <li key={company.name} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-ink">{company.name}</span>
                    <span className="shrink-0 rounded-md bg-soft px-1.5 py-0.5 text-[10px] font-semibold text-muted">{company.count} remote</span>
                  </li>
                ))}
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
            <h3 className="font-display text-sm font-bold text-ink">Remote roles by source</h3>
            {overview.topSources.length === 0 ? (
              <p className="mt-2 text-xs text-muted">No remote listings yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {overview.topSources.map((source) => (
                  <li key={source.source} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-muted">{source.name || source.source}</span>
                    <span className="shrink-0 font-semibold text-ink">{source.count}</span>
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
              Every listing in the Nomad Center is marked remote by its source. A remote listing can still name a hiring region or time zone. Check the job page and the company site before you apply.
            </p>
          </div>

          <div className="card p-5">
            <p className="font-display text-sm font-bold text-ink">Nomad toolkit</p>
            <div className="mt-2 space-y-1.5 text-xs">
              <Link href="/insights" className="block font-semibold text-brand hover:underline">
                Pay insights →
              </Link>
              <Link href="/applications" className="block font-semibold text-brand hover:underline">
                Track applications →
              </Link>
              <Link href="/resume" className="block font-semibold text-brand hover:underline">
                Keep your resume ready →
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
