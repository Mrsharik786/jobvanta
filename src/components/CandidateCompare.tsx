'use client';

import { useEffect, useState } from 'react';
import { Loader2, Star, Users, X } from 'lucide-react';
import { Alert, MatchRing } from './ui';
import { APPLICATION_STATUS_LABELS } from '@/lib/types';
import { recommendationLabel, recommendationTone } from '@/lib/scorecard-options';
import { EDUCATION_LABELS, cn, formatDate, timeAgo } from '@/lib/utils';

interface CompareScorecard {
  authorName: string;
  rating: number;
  recommendation: string;
  strengths: string;
  concerns: string;
  updatedAt: string;
}

interface CompareApplication {
  id: string;
  status: string;
  shortlisted: boolean;
  source: string;
  appliedAt: string | null;
  createdAt: string;
  hasCoverLetter: boolean;
  job: {
    id: string;
    title: string;
    location: string;
    employmentType: string;
    skillsRequired: string[];
    matchedRequiredSkills: string[];
  };
  candidate: {
    id: string;
    name: string;
    headline: string;
    location: string;
    yearsExperience: number;
    highestEducation: string;
    skills: string[];
    summary: string;
    certifications: string[];
    languages: string[];
  };
  resume: { id: string; name: string; atsScore: number; source: string } | null;
  scorecards: CompareScorecard[];
  averageRating: number | null;
}

export interface CandidateCompareProps {
  /** Two to four application ids to compare side by side. */
  ids: string[];
  onClose: () => void;
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={12} className={cn(rating >= n ? 'fill-amber-400 text-amber-500' : 'text-muted/40')} />
      ))}
    </span>
  );
}

/**
 * Self-contained side-by-side comparison modal. Fetches the comparison from
 * /api/employer/applications/compare and closes on Escape, backdrop click, or
 * the close button.
 */
export function CandidateCompare({ ids, onClose }: CandidateCompareProps) {
  const [applications, setApplications] = useState<CompareApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const key = ids.join(',');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/employer/applications/compare?ids=${encodeURIComponent(key)}`, { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || 'Could not load the comparison.');
        if (!cancelled) setApplications(Array.isArray(data.applications) ? data.applications : []);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the comparison.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (key) load();
    else {
      setApplications([]);
      setLoading(false);
    }
    return () => {
      cancelled = true;
    };
  }, [key]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Compare applicants" onClick={onClose}>
      <div className="modal-panel max-w-6xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
              <Users size={19} />
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Compare applicants</h2>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Profile facts, resume ATS scores, and team scorecards side by side. ATS scores and match facts come from what candidates provided.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:bg-soft" aria-label="Close comparison">
            <X size={18} />
          </button>
        </div>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
            <Loader2 size={16} className="animate-spin" /> Loading comparison…
          </div>
        )}
        {!loading && error && <Alert tone="error">{error}</Alert>}
        {!loading && !error && applications.length === 0 && (
          <p className="rounded-xl border border-line bg-soft/40 p-6 text-center text-sm text-muted">No applicants to compare.</p>
        )}
        {!loading && !error && applications.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[720px] border-collapse text-left align-top text-sm">
              <thead>
                <tr className="bg-soft/60">
                  <th scope="col" className="w-36 shrink-0 border-b border-line px-3 py-3 text-[11px] font-bold uppercase tracking-wide text-muted sm:px-4">
                    Applicant
                  </th>
                  {applications.map((app) => (
                    <th key={app.id} scope="col" className="min-w-[190px] border-b border-l border-line px-3 py-3 sm:px-4">
                      <p className="font-display text-sm font-bold text-ink">{app.candidate.name}</p>
                      <p className="mt-0.5 text-[11px] font-normal text-muted">{app.candidate.headline || 'Candidate'}</p>
                      <p className="mt-1 text-[11px] font-normal text-muted">
                        Applied to <span className="font-semibold text-ink">{app.job.title}</span>
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="badge bg-brand-soft text-brand">{APPLICATION_STATUS_LABELS[app.status as keyof typeof APPLICATION_STATUS_LABELS] ?? app.status}</span>
                        {app.shortlisted && <span className="badge bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">Shortlisted</span>}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-line">
                  <th scope="row" className="px-3 py-3 text-[11px] font-bold uppercase tracking-wide text-muted sm:px-4">Experience</th>
                  {applications.map((app) => (
                    <td key={app.id} className="border-l border-line px-3 py-3 align-top text-xs text-ink sm:px-4">
                      <p className="font-semibold">{app.candidate.yearsExperience} yr{app.candidate.yearsExperience === 1 ? '' : 's'} experience</p>
                      <p className="mt-0.5 text-muted">{EDUCATION_LABELS[app.candidate.highestEducation] ?? app.candidate.highestEducation}</p>
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-line">
                  <th scope="row" className="px-3 py-3 text-[11px] font-bold uppercase tracking-wide text-muted sm:px-4">Location</th>
                  {applications.map((app) => (
                    <td key={app.id} className="border-l border-line px-3 py-3 align-top text-xs text-ink sm:px-4">{app.candidate.location || 'Not set'}</td>
                  ))}
                </tr>
                <tr className="border-b border-line">
                  <th scope="row" className="px-3 py-3 text-[11px] font-bold uppercase tracking-wide text-muted sm:px-4">Required skills</th>
                  {applications.map((app) => {
                    const total = app.job.skillsRequired.length;
                    const matched = app.job.matchedRequiredSkills;
                    return (
                      <td key={app.id} className="border-l border-line px-3 py-3 align-top text-xs text-ink sm:px-4">
                        {total === 0 ? (
                          <p className="text-muted">No required skills listed for this job.</p>
                        ) : (
                          <p className={cn('font-semibold', matched.length > 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted')}>
                            {matched.length} of {total} listed required skills found in profile
                          </p>
                        )}
                        {app.candidate.skills.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {app.candidate.skills.slice(0, 16).map((s) => {
                              const isMatched = matched.some((m) => m.toLowerCase() === s.toLowerCase());
                              return (
                                <span key={s} className={cn('rounded-md px-1.5 py-0.5 text-[10px] font-medium', isMatched ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-soft text-ink')}>
                                  {s}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr className="border-b border-line">
                  <th scope="row" className="px-3 py-3 text-[11px] font-bold uppercase tracking-wide text-muted sm:px-4">Resume</th>
                  {applications.map((app) => (
                    <td key={app.id} className="border-l border-line px-3 py-3 align-top text-xs text-ink sm:px-4">
                      {app.resume ? (
                        <div className="flex items-center gap-2.5">
                          <MatchRing score={app.resume.atsScore} size={40} stroke={4} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{app.resume.name}</p>
                            <p className="mt-0.5 text-[11px] text-muted">ATS score {app.resume.atsScore}/100 · {app.resume.source === 'BUILDER' ? 'Built on JOBVANTA' : 'Uploaded'}</p>
                          </div>
                        </div>
                      ) : (
                        <p className="text-muted">No resume on file.</p>
                      )}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-line">
                  <th scope="row" className="px-3 py-3 text-[11px] font-bold uppercase tracking-wide text-muted sm:px-4">Team scorecards</th>
                  {applications.map((app) => (
                    <td key={app.id} className="border-l border-line px-3 py-3 align-top text-xs text-ink sm:px-4">
                      {app.scorecards.length === 0 ? (
                        <p className="text-muted">No scorecards yet.</p>
                      ) : (
                        <div className="space-y-2">
                          <p className="flex flex-wrap items-center gap-2 font-semibold">
                            {app.averageRating != null && (
                              <>
                                <Stars rating={Math.round(app.averageRating)} />
                                <span>{app.averageRating.toFixed(1)} avg</span>
                              </>
                            )}
                            <span className="font-normal text-muted">· {app.scorecards.length} scorecard{app.scorecards.length === 1 ? '' : 's'}</span>
                          </p>
                          <ul className="space-y-1.5">
                            {app.scorecards.map((c, i) => (
                              <li key={i} className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium">{c.authorName}:</span>
                                <span className={cn('badge', recommendationTone(c.recommendation))}>{recommendationLabel(c.recommendation)}</span>
                                <Stars rating={c.rating} />
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-line">
                  <th scope="row" className="px-3 py-3 text-[11px] font-bold uppercase tracking-wide text-muted sm:px-4">Cover letter</th>
                  {applications.map((app) => (
                    <td key={app.id} className="border-l border-line px-3 py-3 align-top text-xs text-ink sm:px-4">
                      {app.hasCoverLetter ? 'Included' : <span className="text-muted">Not attached</span>}
                    </td>
                  ))}
                </tr>
                <tr className="border-b border-line">
                  <th scope="row" className="px-3 py-3 text-[11px] font-bold uppercase tracking-wide text-muted sm:px-4">Applied</th>
                  {applications.map((app) => (
                    <td key={app.id} className="border-l border-line px-3 py-3 align-top text-xs text-ink sm:px-4">
                      {formatDate(app.appliedAt ?? app.createdAt)}
                      <span className="block text-[11px] text-muted">{timeAgo(app.appliedAt ?? app.createdAt)}</span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="px-3 py-3 text-[11px] font-bold uppercase tracking-wide text-muted sm:px-4">Summary</th>
                  {applications.map((app) => (
                    <td key={app.id} className="border-l border-line px-3 py-3 align-top text-xs leading-relaxed text-ink/85 sm:px-4">
                      {app.candidate.summary ? <span className="line-clamp-6">{app.candidate.summary}</span> : <span className="text-muted">No summary provided.</span>}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
