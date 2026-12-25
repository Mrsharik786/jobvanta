'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Bookmark, Check, Filter, Loader2, Search, SlidersHorizontal, X } from 'lucide-react';
import type { JobFacets, JobSearchParams, JobSearchResult } from '@/lib/jobs/search';
import { EMPLOYMENT_TYPE_LABELS, EXPERIENCE_LABELS } from '@/lib/utils';
import { JobCard } from './JobCard';
import { Alert, EmptyState } from './ui';

const TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'APPRENTICESHIP', 'FREELANCE', 'TEMPORARY'];
const LEVELS = ['ENTRY', 'MID', 'SENIOR', 'LEAD', 'EXECUTIVE', 'INTERNSHIP', 'APPRENTICESHIP'];
const WORKPLACE = [
  { value: '', label: 'Any workplace' },
  { value: 'REMOTE', label: 'Remote' },
  { value: 'HYBRID', label: 'Hybrid' },
  { value: 'ONSITE', label: 'On-site' },
];
const POSTED = [
  { value: '', label: 'Any time' },
  { value: '1', label: 'Last 24 hours' },
  { value: '3', label: 'Last 3 days' },
  { value: '7', label: 'Last 7 days' },
  { value: '14', label: 'Last 14 days' },
  { value: '30', label: 'Last 30 days' },
];

function serialize(p: JobSearchParams): string {
  const sp = new URLSearchParams();
  if (p.q) sp.set('q', p.q);
  if (p.location) sp.set('location', p.location);
  if (p.workplace) sp.set('workplace', p.workplace);
  if (p.employmentTypes?.length) sp.set('type', p.employmentTypes.join(','));
  if (p.experienceLevels?.length) sp.set('level', p.experienceLevels.join(','));
  if (p.education?.length) sp.set('education', p.education.join(','));
  if (p.industries?.length) sp.set('industry', p.industries.join(','));
  if (p.source) sp.set('source', p.source);
  if (p.country) sp.set('country', p.country);
  if (p.currency) sp.set('currency', p.currency);
  if (p.minSalaryAnnual) sp.set('minSalary', String(p.minSalaryAnnual));
  if (p.postedDays) sp.set('posted', String(p.postedDays));
  if (p.sort) sp.set('sort', p.sort);
  if (p.page && p.page > 1) sp.set('page', String(p.page));
  if (p.category) sp.set('category', p.category);
  sp.set('limit', '12');
  return sp.toString();
}

const EMPTY: JobSearchParams = { q: '', location: '', workplace: '', employmentTypes: [], experienceLevels: [], education: [], industries: [], source: '', country: '', currency: '', minSalaryAnnual: null, postedDays: null, sort: 'recent', page: 1, limit: 12, category: '' };

const CATEGORY_NAMES: Record<string, string> = {
  best: 'Best matches',
  recent: 'Recent jobs',
  near: 'Jobs near me',
  remote: 'Remote jobs',
  entry: 'Entry-level jobs',
  'no-experience': 'No experience required',
  internships: 'Internships',
  apprenticeships: 'Apprenticeships',
  'high-paying': 'High-paying jobs',
  skills: 'Jobs matching my skills',
  'may-qualify': 'Jobs I may qualify for',
};

export function JobsExplorer({
  initialParams,
  initialResult,
  facets,
  countries = [],
}: {
  initialParams: JobSearchParams;
  initialResult: JobSearchResult;
  facets: JobFacets;
  countries?: Array<{ value: string; label: string }>;
}) {
  const [params, setParams] = useState<JobSearchParams>({ ...EMPTY, ...initialParams });
  const [result, setResult] = useState<JobSearchResult>(initialResult);
  const [searchText, setSearchText] = useState(initialParams.q ?? '');
  const [locationText, setLocationText] = useState(initialParams.location ?? '');
  const [salaryText, setSalaryText] = useState(initialParams.minSalaryAnnual ? String(initialParams.minSalaryAnnual) : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveNeedAuth, setSaveNeedAuth] = useState(false);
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
    const qs = serialize(params);
    const url = `/api/jobs?${qs}`;
    fetch(url, { signal: controller.signal, cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || 'Could not load jobs.');
        if (id === seq.current) setResult(data as JobSearchResult);
      })
      .catch((err) => {
        if (err?.name !== 'AbortError' && id === seq.current) setError(err?.message || 'Could not load jobs.');
      })
      .finally(() => {
        if (id === seq.current) setLoading(false);
      });
    try {
      window.history.replaceState(null, '', qs ? `/jobs?${qs}` : '/jobs');
    } catch {
      // ignore history errors
    }
    return () => controller.abort();
  }, [params]);

  function patch(next: Partial<JobSearchParams>) {
    setParams((p) => ({ ...p, ...next, page: next.page ?? 1 }));
  }

  function toggle(key: 'employmentTypes' | 'experienceLevels' | 'industries', value: string) {
    setParams((p) => {
      const arr: string[] = p[key] ?? [];
      const next = arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
      return { ...p, page: 1, employmentTypes: key === 'employmentTypes' ? next : p.employmentTypes, experienceLevels: key === 'experienceLevels' ? next : p.experienceLevels, industries: key === 'industries' ? next : p.industries };
    });
  }

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    patch({ q: searchText.trim(), location: locationText.trim(), minSalaryAnnual: salaryText && Number(salaryText) > 0 ? Math.round(Number(salaryText)) : null });
  }

  function clearAll() {
    setSearchText('');
    setLocationText('');
    setSalaryText('');
    const keepCategory = params.category;
    setParams({ ...EMPTY, category: keepCategory });
  }

  function suggestedName(): string {
    const parts: string[] = [];
    if (params.q) parts.push(params.q);
    if (params.location) parts.push(`in ${params.location}`);
    if (params.workplace === 'REMOTE') parts.push('Remote');
    else if (params.workplace === 'HYBRID') parts.push('Hybrid');
    else if (params.workplace === 'ONSITE') parts.push('On-site');
    if (parts.length > 0) return parts.join(' ').slice(0, 80);
    const cat = CATEGORY_NAMES[params.category ?? ''];
    if (cat) return cat;
    if (params.country) {
      const country = countries.find((c) => c.value === params.country);
      if (country) return `${country.label} jobs`.slice(0, 80);
    }
    return 'All jobs';
  }

  function toggleSavePanel() {
    if (!saveOpen) {
      setSaveName(suggestedName());
      setSaveError('');
      setSaveNeedAuth(false);
    }
    setSaveMsg('');
    setSaveOpen((v) => !v);
  }

  async function saveSearch(e: React.FormEvent) {
    e.preventDefault();
    const name = saveName.trim();
    if (!name) {
      setSaveError('Enter a name for this search.');
      return;
    }
    setSaving(true);
    setSaveError('');
    setSaveNeedAuth(false);
    try {
      const res = await fetch('/api/saved-searches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          params: {
            q: params.q ?? '',
            location: params.location ?? '',
            workplace: params.workplace ?? '',
            employmentTypes: params.employmentTypes ?? [],
            experienceLevels: params.experienceLevels ?? [],
            education: params.education ?? [],
            industries: params.industries ?? [],
            source: params.source ?? '',
            country: params.country ?? '',
            currency: params.currency ?? '',
            minSalaryAnnual: params.minSalaryAnnual ?? null,
            postedDays: params.postedDays ?? null,
            sort: params.sort ?? 'recent',
            category: params.category ?? '',
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setSaveNeedAuth(true);
        throw new Error('Sign in to save searches.');
      }
      if (!res.ok) throw new Error(data?.error || 'Could not save this search.');
      setSaveOpen(false);
      setSaveMsg(`Saved “${data.search?.name ?? name}”. New jobs that match it will trigger an alert.`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save this search.');
    } finally {
      setSaving(false);
    }
  }

  const activeCount = useMemo(() => {
    let n = 0;
    if (params.q) n++;
    if (params.location) n++;
    if (params.workplace) n++;
    if (params.employmentTypes?.length) n++;
    if (params.experienceLevels?.length) n++;
    if (params.industries?.length) n++;
    if (params.source) n++;
    if (params.country) n++;
    if (params.currency) n++;
    if (params.minSalaryAnnual) n++;
    if (params.postedDays) n++;
    if (params.category) n++;
    return n;
  }, [params]);

  const filters = (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="font-display text-sm font-bold text-ink">Filters</p>
        {activeCount > 0 && <button type="button" onClick={clearAll} className="cursor-pointer text-xs font-bold text-brand hover:underline">Clear all ({activeCount})</button>}
      </div>
      <div>
        <p className="label">Workplace</p>
        <div className="grid grid-cols-2 gap-1.5">
          {WORKPLACE.map((w) => (
            <button key={w.value} type="button" onClick={() => patch({ workplace: w.value as JobSearchParams['workplace'] })} className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${params.workplace === w.value ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-card text-muted hover:text-ink'}`}>
              {w.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="label">Employment type</p>
        <div className="space-y-1.5">
          {TYPES.map((t) => (
            <label key={t} className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
              <input type="checkbox" checked={params.employmentTypes?.includes(t) ?? false} onChange={() => toggle('employmentTypes', t)} className="h-4 w-4 rounded accent-[var(--brand)]" />
              {EMPLOYMENT_TYPE_LABELS[t]}
            </label>
          ))}
        </div>
      </div>
      <div>
        <p className="label">Experience level</p>
        <div className="space-y-1.5">
          {LEVELS.map((l) => (
            <label key={l} className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
              <input type="checkbox" checked={params.experienceLevels?.includes(l) ?? false} onChange={() => toggle('experienceLevels', l)} className="h-4 w-4 rounded accent-[var(--brand)]" />
              {EXPERIENCE_LABELS[l]}
            </label>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor="filter-posted" className="label">Date posted</label>
        <select id="filter-posted" className="select" value={params.postedDays ? String(params.postedDays) : ''} onChange={(e) => patch({ postedDays: e.target.value ? Number(e.target.value) : null })}>
          {POSTED.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      {facets.industries.length > 0 && (
        <div>
          <p className="label">Industry</p>
          <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
            {facets.industries.slice(0, 12).map((ind) => (
              <label key={ind.value} className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                <input type="checkbox" checked={params.industries?.includes(ind.value) ?? false} onChange={() => toggle('industries', ind.value)} className="h-4 w-4 rounded accent-[var(--brand)]" />
                <span className="flex-1 truncate">{ind.value}</span>
                <span className="text-[10px] text-muted">{ind.count}</span>
              </label>
            ))}
          </div>
        </div>
      )}
      <div>
        <label htmlFor="filter-country" className="label">Country</label>
        <select id="filter-country" className="select" value={params.country ?? ''} onChange={(e) => patch({ country: e.target.value })} aria-describedby="filter-country-hint">
          <option value="">Any country</option>
          {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <p id="filter-country-hint" className="hint">Matches the location text in each listing.</p>
      </div>
      {facets.currencies && facets.currencies.length > 0 && (
        <div>
          <label htmlFor="filter-currency" className="label">Pay currency</label>
          <select id="filter-currency" className="select" value={params.currency ?? ''} onChange={(e) => patch({ currency: e.target.value })}>
            <option value="">Any currency</option>
            {facets.currencies.map((c) => <option key={c.value} value={c.value}>{c.value} ({c.count})</option>)}
          </select>
          <p className="hint">Only jobs that list pay in this currency.</p>
        </div>
      )}
      {facets.sources.length > 0 && (
        <div>
          <label htmlFor="filter-source" className="label">Source</label>
          <select id="filter-source" className="select" value={params.source ?? ''} onChange={(e) => patch({ source: e.target.value })}>
            <option value="">All sources</option>
            {facets.sources.map((s) => <option key={s.value} value={s.value}>{s.value} ({s.count})</option>)}
          </select>
        </div>
      )}
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[270px_1fr]">
      <aside className="hidden lg:block">
        <div className="card sticky top-6 p-5">{filters}</div>
      </aside>

      <div className="min-w-0">
        <form onSubmit={submitSearch} className="card mb-5 p-4">
          <div className="grid gap-3 md:grid-cols-[1fr_0.8fr_auto]">
            <div>
              <label htmlFor="jobs-q" className="sr-only">Job title, skill, or company</label>
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input id="jobs-q" className="input pl-10" placeholder="Job title, skill, or company" value={searchText} onChange={(e) => setSearchText(e.target.value)} maxLength={120} />
              </div>
            </div>
            <div>
              <label htmlFor="jobs-location" className="sr-only">Location</label>
              <input id="jobs-location" className="input" placeholder="City, state, or country" value={locationText} onChange={(e) => setLocationText(e.target.value)} maxLength={100} />
            </div>
            <button type="submit" className="btn btn-primary">Search jobs</button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label htmlFor="jobs-salary" className="text-xs font-semibold text-muted">Minimum annual salary</label>
            <input id="jobs-salary" type="number" min={0} step={1000} inputMode="numeric" className="input w-32 py-1.5 text-xs" placeholder="e.g. 60000" value={salaryText} onChange={(e) => setSalaryText(e.target.value)} onBlur={() => patch({ minSalaryAnnual: salaryText && Number(salaryText) > 0 ? Math.round(Number(salaryText)) : null })} />
            <select aria-label="Minimum annual salary currency" className="select w-24 py-1.5 text-xs" value={params.minSalaryAnnual ? 'USD' : ''} onChange={() => undefined} disabled>
              <option value="USD">USD</option>
              <option value="">Any</option>
            </select>
            <button type="button" onClick={() => setShowFilters((v) => !v)} className="btn btn-secondary btn-sm ml-auto lg:hidden">
              <SlidersHorizontal size={14} /> Filters {activeCount > 0 && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] text-white">{activeCount}</span>}
            </button>
          </div>
          {showFilters && <div className="mt-4 border-t border-line pt-4 lg:hidden">{filters}</div>}
        </form>

        {saveOpen && (
          <form onSubmit={saveSearch} id="save-search-panel" className="card mb-5 p-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><Bookmark size={16} /></span>
              <div className="min-w-0 flex-1">
                <label htmlFor="save-search-name" className="label text-sm">Search name</label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="save-search-name"
                    className="input min-w-0 flex-1 py-2 text-sm"
                    value={saveName}
                    onChange={(e) => setSaveName(e.target.value)}
                    maxLength={80}
                    placeholder="e.g. Remote customer support jobs"
                  />
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !saveName.trim()}>
                    {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save search
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSaveOpen(false)}><X size={14} /> Cancel</button>
                </div>
                <p className="hint">Saves your current filters. JOBVANTA alerts you when new listings match them. You can turn alerts off any time in Saved Searches.</p>
                {saveError && (
                  <Alert tone="error" className="mt-3">
                    {saveError}{' '}
                    {saveNeedAuth && <Link href="/login?next=/jobs" className="font-bold underline">Sign in</Link>}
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
              <Link href="/searches" className="font-bold underline">View saved searches</Link>
            </Alert>
          </div>
        )}

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-ink" aria-live="polite">
              {loading ? 'Updating results…' : `${result.total.toLocaleString()} job${result.total === 1 ? '' : 's'} found`}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {result.profileUsed ? 'Match scores are estimated from your profile.' : 'Add your resume to unlock personalized match scores.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={toggleSavePanel} className="btn btn-secondary btn-sm" aria-expanded={saveOpen} aria-controls="save-search-panel">
              <Bookmark size={14} /> Save this search
            </button>
            <Link href="/searches" className="text-xs font-bold text-brand hover:underline">Saved searches</Link>
            {loading && <Loader2 size={16} className="animate-spin text-brand" />}
            <label htmlFor="jobs-sort" className="text-xs font-semibold text-muted">Sort</label>
            <select id="jobs-sort" className="select w-auto py-2 text-xs" value={params.sort ?? 'recent'} onChange={(e) => patch({ sort: e.target.value as JobSearchParams['sort'] })}>
              <option value="recent">Most recent</option>
              <option value="match">Best match</option>
              <option value="salary">Highest salary</option>
            </select>
          </div>
        </div>

        {error && <Alert tone="error" className="mb-4">{error}</Alert>}

        {result.jobs.length > 0 ? (
          <>
            <div className="stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {result.jobs.map((job) => <JobCard key={job.id} job={job} />)}
            </div>
            {result.pages > 1 && (
              <nav className="mt-8 flex flex-wrap items-center justify-center gap-1.5" aria-label="Pagination">
                <button type="button" disabled={result.page <= 1 || loading} onClick={() => patch({ page: result.page - 1 })} className="btn btn-secondary btn-sm">← Previous</button>
                {Array.from({ length: result.pages }, (_, i) => i + 1)
                  .filter((n) => n === 1 || n === result.pages || Math.abs(n - result.page) <= 1)
                  .map((n, idx, arr) => (
                    <span key={n} className="flex items-center gap-1.5">
                      {idx > 0 && n - arr[idx - 1]! > 1 && <span className="px-1 text-xs text-muted">…</span>}
                      <button type="button" onClick={() => patch({ page: n })} aria-current={n === result.page ? 'page' : undefined} className={`grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-xs font-bold transition-colors ${n === result.page ? 'bg-brand text-white' : 'border border-line bg-card text-muted hover:text-ink'}`}>
                        {n}
                      </button>
                    </span>
                  ))}
                <button type="button" disabled={result.page >= result.pages || loading} onClick={() => patch({ page: result.page + 1 })} className="btn btn-secondary btn-sm">Next →</button>
              </nav>
            )}
          </>
        ) : (
          !loading && (
            <EmptyState
              icon={Filter}
              title="No jobs match these filters"
              description="Try removing a filter, widening the location, or searching with fewer words. New roles arrive as sources refresh."
              action={<button type="button" onClick={clearAll} className="btn btn-primary btn-sm"><X size={14} /> Clear all filters</button>}
            />
          )
        )}
      </div>
    </div>
  );
}
