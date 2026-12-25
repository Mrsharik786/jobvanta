'use client';

import Link from 'next/link';
import { Clock, MapPin, Wallet, ArrowUpRight, Sparkles } from 'lucide-react';
import type { JobWithMatch } from '@/lib/types';
import { REMOTE_SCOPE_LABELS, detectTimeZoneHints, explainRemoteScope, remoteWorkFit, remoteWorkFitLabel } from '@/lib/remote-prefs';
import { countryLabel } from '@/lib/countries';
import { EMPLOYMENT_TYPE_LABELS, EXPERIENCE_LABELS, WORKPLACE_LABELS, cn, formatSalary, timeAgo } from '@/lib/utils';
import { CompanyAvatar, MatchRing } from './ui';
import { SaveButton } from './SaveButton';

export function JobCard({ job, compact = false, workFrom = '' }: { job: JobWithMatch; compact?: boolean; workFrom?: string }) {
  const salary = formatSalary(job);
  const skills = (job.skillsRequired?.length ? job.skillsRequired : job.tags ?? []).slice(0, compact ? 2 : 4);
  const isClosed = job.status && job.status !== 'ACTIVE';
  const isRemote = job.isRemote || job.workplaceType === 'REMOTE';
  const scopeEvidence = isRemote ? explainRemoteScope(job) : null;
  const workFit = isRemote && workFrom ? remoteWorkFit(job, workFrom) : null;
  const tzHints = isRemote ? detectTimeZoneHints(`${job.title}\n${job.location || ''}\n${job.description || ''}`) : [];
  const ageMs = Date.now() - new Date(job.discoveredAt).getTime();
  const isNew = ageMs >= 0 && ageMs <= 86400000;
  const closesMs = job.expiresAt ? new Date(job.expiresAt).getTime() - Date.now() : null;
  const closesSoonDays = closesMs != null && closesMs > 0 && closesMs <= 7 * 86400000 ? Math.max(1, Math.ceil(closesMs / 86400000)) : null;
  return (
    <article className="group relative flex h-full flex-col rounded-2xl border border-line bg-card p-4 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-pop sm:p-5">
      <div className="flex items-start gap-3">
        <CompanyAvatar name={job.companyName} logoUrl={job.companyLogo} size={compact ? 'md' : 'lg'} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Link href={`/jobs/${job.id}`} className="block font-display text-[15px] font-bold leading-snug tracking-tight text-ink line-clamp-2 transition-colors hover:text-brand sm:text-base">
                {job.title}
              </Link>
              <p className="mt-0.5 truncate text-sm text-muted">{job.companyName}</p>
            </div>
            <SaveButton jobId={job.id} initialSaved={Boolean(job.saved)} compact className="shrink-0" />
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted">
        <span className="inline-flex items-center gap-1">
          <MapPin size={13} />
          <span className="max-w-[160px] truncate">{job.location}</span>
        </span>
        {salary && (
          <span className="inline-flex items-center gap-1 font-medium text-ink">
            <Wallet size={13} />
            {salary}
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <Clock size={13} />
          {timeAgo(job.postedAt || job.discoveredAt)}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {job.workplaceType && job.workplaceType !== 'UNKNOWN' && (
          <span className="badge bg-brand-soft text-brand">{WORKPLACE_LABELS[job.workplaceType] ?? job.workplaceType}</span>
        )}
        {(job.isRemote || job.workplaceType === 'REMOTE') && job.remoteScope && job.remoteScope !== 'UNKNOWN' && (
          <span
            title={scopeEvidence?.evidence ? `Why “${REMOTE_SCOPE_LABELS[job.remoteScope]}”: ${scopeEvidence.evidence}` : 'Remote eligibility read from the listing location and text'}
            className={cn(
              'badge',
              job.remoteScope === 'WORLDWIDE' && 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
              job.remoteScope === 'REGION' && 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
              job.remoteScope === 'COUNTRY' && 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
            )}
          >
            {REMOTE_SCOPE_LABELS[job.remoteScope]}
          </span>
        )}
        <span className="badge bg-soft text-muted">{EMPLOYMENT_TYPE_LABELS[job.employmentType] ?? job.employmentType}</span>
        {isNew && <span className="badge bg-brand-soft text-brand">New</span>}
        {closesSoonDays != null && (
          <span className="badge bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">Closes in {closesSoonDays}d</span>
        )}
        {workFit && workFrom && (
          <span
            title="Read from the listing location and text. Always check the original listing before you apply."
            className={cn(
              'badge',
              workFit === 'ELIGIBLE'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
            )}
          >
            {remoteWorkFitLabel(workFit, countryLabel(workFrom))}
          </span>
        )}
        {tzHints.length > 0 && (
          <span title="Time zone mentioned in the listing. Not a guarantee of required hours." className="badge bg-soft text-muted">
            Mentions {tzHints.slice(0, 2).join(' / ')}
          </span>
        )}
        {job.experienceLevel && job.experienceLevel !== 'UNKNOWN' && (
          <span className="badge bg-soft text-muted">{EXPERIENCE_LABELS[job.experienceLevel] ?? job.experienceLevel}</span>
        )}
        {job.minYears === 0 && ['ENTRY', 'INTERNSHIP', 'APPRENTICESHIP'].includes(job.experienceLevel) && (
          <span className="badge bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">No experience required</span>
        )}
        {isClosed && <span className="badge bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">Closed</span>}
      </div>

      {!compact && skills.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {skills.map((s) => (
            <span key={s} className="rounded-md bg-soft px-2 py-0.5 text-[11px] font-medium text-muted">
              {s}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto flex items-end justify-between gap-3 pt-4">
        <div className="min-w-0">
          {job.match ? (
            <MatchRing score={job.match.score} size={compact ? 44 : 50} stroke={5} />
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-muted">
              <Sparkles size={12} /> Add resume for match score
            </span>
          )}
          <p className="mt-1.5 truncate text-[11px] text-muted" title={job.sourceName || job.source}>
            Source: {job.sourceName || job.source}
          </p>
          <p className="truncate text-[10px] text-muted">Checked {timeAgo(job.lastCheckedAt)}</p>
        </div>
        <Link href={`/jobs/${job.id}`} className="btn btn-soft btn-sm shrink-0">
          View job <ArrowUpRight size={14} />
        </Link>
      </div>
    </article>
  );
}
