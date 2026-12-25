'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BriefcaseBusiness, ExternalLink, Loader2, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import type { EmployerJobInputJson } from './JobForm';
import { Alert, EmptyState } from './ui';
import { EMPLOYMENT_TYPE_LABELS, WORKPLACE_LABELS, cn, formatDate, formatSalary } from '@/lib/utils';

export interface ManagedJob extends EmployerJobInputJson {
  applicationCount: number;
  createdAt: string;
}

export function EmployerJobsManager({ initialJobs }: { initialJobs: ManagedJob[] }) {
  const router = useRouter();
  const [jobs, setJobs] = useState(initialJobs);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'REMOVED'>('ALL');
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return jobs.filter((j) => {
      if (filter === 'ACTIVE' && j.status !== 'ACTIVE') return false;
      if (filter === 'REMOVED' && j.status !== 'REMOVED') return false;
      return !q || `${j.title} ${j.location}`.toLowerCase().includes(q);
    });
  }, [jobs, query, filter]);

  async function remove(job: ManagedJob) {
    if (!window.confirm(`Remove "${job.title}" from JOBVANTA? It will disappear from search and candidates with it saved will be notified. This cannot be undone.`)) return;
    setBusyId(job.id);
    setError('');
    setMessage('');
    try {
      const res = await fetch(`/api/employer/jobs/${job.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not remove this listing.');
      setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, status: 'REMOVED' } : j)));
      setMessage(`"${job.title}" was removed.`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove this listing.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <div>
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}
      {message && <Alert tone="success" className="mb-4">{message}</Alert>}

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input py-2 pl-9 text-sm" placeholder="Search your listings" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search job listings" />
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            {(['ALL', 'ACTIVE', 'REMOVED'] as const).map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={cn('chip', filter === f && 'chip-active')}>{f === 'ALL' ? 'All' : f === 'ACTIVE' ? 'Active' : 'Removed'} ({f === 'ALL' ? jobs.length : jobs.filter((j) => (f === 'ACTIVE' ? j.status === 'ACTIVE' : j.status === 'REMOVED')).length})</button>
            ))}
          </div>
          <Link href="/employer/jobs/new" className="btn btn-primary btn-sm shrink-0"><Plus size={14} /> Post a job</Link>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={BriefcaseBusiness} title={jobs.length === 0 ? 'No job listings yet' : 'No listings match these filters'} description={jobs.length === 0 ? 'Post your first role. It will appear in JOBVANTA job search right away and candidates can apply with one click.' : 'Try a different search or filter.'} action={jobs.length === 0 ? <Link href="/employer/jobs/new" className="btn btn-primary"><Plus size={15} /> Post your first job</Link> : undefined} />
      ) : (
        <div className="space-y-3">
          {filtered.map((job) => {
            const salary = formatSalary(job as never);
            const removed = job.status === 'REMOVED';
            return (
              <article key={job.id} className={cn('card p-4 sm:p-5', removed && 'opacity-70')}>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-bold tracking-tight text-ink sm:text-lg">{job.title}</h2>
                      <span className={cn('badge', job.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : removed ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' : 'bg-soft text-muted')}>
                        {job.status === 'ACTIVE' ? 'Active' : job.status === 'REMOVED' ? 'Removed' : job.status === 'PENDING' ? 'Pending review' : job.status === 'CLOSED' ? 'Closed' : job.status}
                      </span>
                    </div>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <span>{job.location}</span><span>·</span><span>{WORKPLACE_LABELS[job.workplaceType] ?? job.workplaceType}</span><span>·</span><span>{EMPLOYMENT_TYPE_LABELS[job.employmentType] ?? job.employmentType}</span>
                      {salary && <><span>·</span><span className="font-semibold text-ink">{salary}</span></>}
                    </p>
                    <p className="mt-2 text-xs text-muted">Posted {formatDate(job.createdAt)}{job.expiresAt ? ` · Closes ${formatDate(job.expiresAt)}` : ''} · {job.skillsRequired.length} required skill{job.skillsRequired.length === 1 ? '' : 's'}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <Link href={`/employer/applications?job=${job.id}`} className="btn btn-soft btn-sm"><Users size={14} /> {job.applicationCount} applicant{job.applicationCount === 1 ? '' : 's'}</Link>
                    {!removed && job.status === 'ACTIVE' && <Link href={`/jobs/${job.id}`} className="btn btn-secondary btn-sm"><ExternalLink size={13} /> View live</Link>}
                    {!removed && <Link href={`/employer/jobs/${job.id}/edit`} className="btn btn-secondary btn-sm"><Pencil size={13} /> Edit</Link>}
                    {!removed && <button type="button" onClick={() => remove(job)} disabled={busyId === job.id} className="btn btn-ghost btn-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50">{busyId === job.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />} Remove</button>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
