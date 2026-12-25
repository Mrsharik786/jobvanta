import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import {
  ArrowLeft, BadgeCheck, Briefcase, Building2, CalendarDays, CheckCircle2, Clock, ExternalLink, GraduationCap, Lightbulb, MapPin, ShieldAlert, Sparkles, Wallet, XCircle,
} from 'lucide-react';
import { getDb } from '@/db';
import { applications, jobs, resumes } from '@/db/schema';
import { requireUser } from '@/lib/auth';
import { companySlug } from '@/lib/company';
import { explainRemoteScope } from '@/lib/remote-prefs';
import { getJobById } from '@/lib/jobs/search';
import { AppShell } from '@/components/AppShell';
import { AITools } from '@/components/AITools';
import { JobActions } from '@/components/JobActions';
import { RemoteScopeFeedback } from '@/components/RemoteScopeFeedback';
import { SaveButton } from '@/components/SaveButton';
import { Alert, CompanyAvatar, MatchRing, ScoreBar } from '@/components/ui';
import { EDUCATION_LABELS, EMPLOYMENT_TYPE_LABELS, EXPERIENCE_LABELS, WORKPLACE_LABELS, formatDate, formatSalary, timeAgo } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { title: 'Job not found' };
  const found = await getJobById(id, null);
  return { title: found ? `${found.job.title} at ${found.job.companyName}` : 'Job not found' };
}

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const found = await getJobById(id, user).catch(() => null);
  if (!found) notFound();
  const { job, company } = found;
  const db = await getDb();
  const isRemoteJob = job.isRemote || job.workplaceType === 'REMOTE';
  const [appRows, resumeRows, duplicateRows] = await Promise.all([
    db.select().from(applications).where(and(eq(applications.userId, user.id), eq(applications.jobId, job.id))).limit(1),
    db.select({ id: resumes.id, title: resumes.name, isPrimary: resumes.isPrimary }).from(resumes).where(eq(resumes.userId, user.id)),
    isRemoteJob
      ? db
          .select({ id: jobs.id, sourceName: jobs.sourceName, sourceUrl: jobs.sourceUrl, companyName: jobs.companyName })
          .from(jobs)
          .where(and(eq(jobs.duplicateOfId, job.id), eq(jobs.status, 'DUPLICATE')))
          .limit(8)
      : Promise.resolve([]),
  ]);
  const scopeEvidence = isRemoteJob ? explainRemoteScope(job) : null;
  const app = appRows[0] ? { id: appRows[0].id, status: appRows[0].status, coverLetter: appRows[0].coverLetter } : null;
  const canApply = user.role !== 'EMPLOYER';
  const salary = formatSalary(job);
  const match = job.match;
  const requirements = Array.isArray(job.requirements) ? job.requirements.filter(Boolean) : [];
  const benefits = Array.isArray(job.benefits) ? job.benefits.filter(Boolean) : [];
  const description = (job.description || '').trim() || 'The source did not include a full description. Open the original listing for complete details.';
  const companyName = company?.name ?? job.companyName;
  const logoUrl = job.companyLogo || (company?.logoKey ? `/api/companies/${company.slug}/logo` : null);

  const detailRows = [
    { icon: MapPin, label: 'Location', value: job.location },
    { icon: Building2, label: 'Workplace', value: WORKPLACE_LABELS[job.workplaceType] ?? job.workplaceType },
    { icon: Briefcase, label: 'Employment type', value: EMPLOYMENT_TYPE_LABELS[job.employmentType] ?? job.employmentType },
    { icon: Sparkles, label: 'Experience level', value: EXPERIENCE_LABELS[job.experienceLevel] ?? job.experienceLevel },
    { icon: GraduationCap, label: 'Education', value: EDUCATION_LABELS[job.educationRequirement] ?? 'Not stated' },
    ...(salary ? [{ icon: Wallet, label: 'Salary', value: salary }] : []),
    ...(job.minYears > 0 ? [{ icon: Clock, label: 'Minimum experience', value: `${job.minYears} year${job.minYears === 1 ? '' : 's'}` }] : []),
    { icon: CalendarDays, label: 'Posted', value: job.postedAt ? formatDate(job.postedAt) : 'Date not stated' },
    ...(job.expiresAt ? [{ icon: CalendarDays, label: 'Closing date', value: formatDate(job.expiresAt) }] : []),
    { icon: Clock, label: 'Last checked', value: timeAgo(job.lastCheckedAt) },
  ];

  return (
    <AppShell user={user}>
      <div className="mb-4">
        <Link href="/jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-ink"><ArrowLeft size={15} /> Back to jobs</Link>
      </div>

      {job.status !== 'ACTIVE' && (
        <Alert tone="warning" className="mb-4">
          {job.status === 'REMOVED' ? 'This listing was removed by JOBVANTA moderation.' : 'This listing is closed or no longer active at the source. You can still view the details, but applications are disabled.'}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {/* Header card */}
          <section className="card overflow-hidden">
            <div className="border-b border-line bg-gradient-to-r from-brand-50 via-indigo-50/40 to-transparent p-5 dark:from-brand-950/50 dark:via-indigo-950/20 sm:p-7">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-start gap-4">
                  <CompanyAvatar name={companyName} logoUrl={logoUrl} size="lg" className="sm:h-16 sm:w-16" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="badge bg-brand-soft text-brand">{job.source === 'employer' ? 'Posted on JOBVANTA' : `Source: ${job.sourceName || job.source}`}</span>
                      {company?.verificationStatus === 'VERIFIED' && <span className="badge bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"><BadgeCheck size={12} /> Verified employer</span>}
                    </div>
                    <h1 className="mt-2 font-display text-2xl font-extrabold leading-tight tracking-[-0.03em] text-ink sm:text-3xl">{job.title}</h1>
                    <p className="mt-1.5 text-sm font-medium text-ink/80">{companyName} · {job.location}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                  <SaveButton jobId={job.id} initialSaved={Boolean(job.saved)} />
                  <span className="text-[11px] text-muted">{job.saved ? 'Saved' : 'Save job'}</span>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {job.workplaceType && job.workplaceType !== 'UNKNOWN' && <span className="badge bg-card text-ink ring-1 ring-line">{WORKPLACE_LABELS[job.workplaceType]}</span>}
                <span className="badge bg-card text-ink ring-1 ring-line">{EMPLOYMENT_TYPE_LABELS[job.employmentType] ?? job.employmentType}</span>
                {job.experienceLevel && job.experienceLevel !== 'UNKNOWN' && <span className="badge bg-card text-ink ring-1 ring-line">{EXPERIENCE_LABELS[job.experienceLevel]}</span>}
                {salary && <span className="badge bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"><Wallet size={12} /> {salary}</span>}
                <span className="badge bg-soft text-muted"><Clock size={12} /> {timeAgo(job.postedAt || job.discoveredAt)}</span>
              </div>
            </div>
            <div className="p-5 sm:p-6">
              <JobActions job={job} application={app} resumes={resumeRows} canApply={canApply} />
            </div>
          </section>

          {isRemoteJob && (
            <RemoteScopeFeedback
              jobId={job.id}
              currentScope={job.remoteScope}
              evidence={scopeEvidence?.evidence ?? null}
              evidenceSource={scopeEvidence?.source ?? null}
            />
          )}

          {/* Description */}
          <section className="card p-5 sm:p-7">
            <h2 className="font-display text-xl font-extrabold tracking-tight text-ink">About the role</h2>
            <div className="mt-4 text-[0.925rem] leading-relaxed text-ink/85">
              {description.split(/\n{2,}/).map((para, i) => (
                <p key={i} className="generated-text mb-3 last:mb-0">{para}</p>
              ))}
            </div>
          </section>

          {(requirements.length > 0 || benefits.length > 0) && (
            <div className="grid gap-6 md:grid-cols-2">
              {requirements.length > 0 && (
                <section className="card p-5 sm:p-6">
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Requirements</h2>
                  <ul className="mt-4 space-y-2.5">
                    {requirements.map((r, i) => (
                      <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-ink/85">
                        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-brand" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {benefits.length > 0 && (
                <section className="card p-5 sm:p-6">
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Benefits & perks</h2>
                  <ul className="mt-4 space-y-2.5">
                    {benefits.map((b, i) => (
                      <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-ink/85">
                        <Sparkles size={15} className="mt-0.5 shrink-0 text-emerald-500" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          {canApply && (
            <AITools jobId={job.id} jobTitle={job.title} companyName={companyName} applicationId={app?.id ?? null} />
          )}

          <section className="rounded-2xl border border-line bg-card/60 p-5 text-xs leading-relaxed text-muted">
            <p className="mb-1.5 flex items-center gap-1.5 font-bold text-ink"><ShieldAlert size={14} /> Listing source and safety</p>
            <p>
              This listing was {job.source === 'employer' ? 'posted directly by the employer on JOBVANTA' : <>discovered from <strong className="text-ink">{job.sourceName || job.source}</strong>, a public or official job source</>}, last seen {timeAgo(job.lastSeenAt)}, and last checked {timeAgo(job.lastCheckedAt)}. JOBVANTA does not guarantee that a listing is genuine or still open. Never share bank details, pay for a job, or buy equipment before checking with the employer.{' '}
              <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="link">View original listing <ExternalLink size={11} className="inline" /></a>
            </p>
            {duplicateRows.length > 0 && (
              <p className="mt-2 border-t border-line pt-2">
                This role is also listed on{' '}
                {duplicateRows.map((dup, index) => (
                  <span key={dup.id}>
                    {index > 0 ? ', ' : ''}
                    <a href={dup.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="link">
                      {dup.sourceName || 'another source'}
                    </a>
                  </span>
                ))}
                . JOBVANTA shows one card for the same role to avoid duplicates.
              </p>
            )}
          </section>
        </div>

        {/* Sidebar */}
        <aside className="space-y-5">
          {/* Match card */}
          <section className="card p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold tracking-tight text-ink">Your match</h2>
              {match && <span className="badge bg-soft text-muted">Estimate</span>}
            </div>
            {match ? (
              <>
                <div className="flex items-center gap-4 rounded-2xl border border-line bg-soft/50 p-3.5">
                  <MatchRing score={match.score} size={68} stroke={7} />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-ink">
                      {match.score >= 80 ? 'Strong match' : match.score >= 65 ? 'Good match' : match.score >= 45 ? 'Partial match' : 'Weak match'}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">Calculated from your profile and this listing. Employers decide on their own criteria.</p>
                  </div>
                </div>

                {match.reasons.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted">Why it matched</p>
                    <ul className="space-y-1.5">
                      {match.reasons.map((r, i) => <li key={i} className="flex gap-2 text-xs leading-relaxed text-ink/85"><CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-500" />{r}</li>)}
                    </ul>
                  </div>
                )}

                <div className="mt-4 grid gap-2.5">
                  <ScoreBar label="Required skills" value={match.breakdown.skills} />
                  <ScoreBar label="Experience" value={match.breakdown.experience} />
                  <ScoreBar label="Education" value={match.breakdown.education} />
                  <ScoreBar label="Certifications" value={match.breakdown.certifications} />
                  <ScoreBar label="Location & workplace" value={match.breakdown.location} />
                  <ScoreBar label="Salary fit" value={match.breakdown.salary} />
                  <ScoreBar label="Title alignment" value={match.breakdown.title} />
                  <ScoreBar label="Your preferences" value={match.breakdown.preferences} />
                </div>

                {(match.matchedSkills.length > 0 || match.missingSkills.length > 0) && (
                  <div className="mt-4 space-y-3">
                    {match.matchedSkills.length > 0 && (
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">Skills you have</p>
                        <div className="flex flex-wrap gap-1.5">{match.matchedSkills.map((s) => <span key={s} className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"><CheckCircle2 size={10} />{s}</span>)}</div>
                      </div>
                    )}
                    {match.missingSkills.length > 0 && (
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">Gaps to address</p>
                        <div className="flex flex-wrap gap-1.5">{match.missingSkills.map((s) => <span key={s} className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"><XCircle size={10} />{s}</span>)}</div>
                      </div>
                    )}
                  </div>
                )}

                {(match.metRequirements.length > 0 || match.missingRequirements.length > 0) && (
                  <details className="mt-4 rounded-xl border border-line bg-soft/40 px-3.5 py-3">
                    <summary className="cursor-pointer text-xs font-bold text-ink">Stated requirements check ({match.metRequirements.length} met, {match.missingRequirements.length} unclear)</summary>
                    <div className="mt-2.5 space-y-2 text-xs leading-relaxed">
                      {match.metRequirements.map((r, i) => <p key={`m${i}`} className="flex gap-1.5 text-ink/80"><CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-500" /><span>{r}</span></p>)}
                      {match.missingRequirements.map((r, i) => <p key={`u${i}`} className="flex gap-1.5 text-muted"><XCircle size={13} className="mt-0.5 shrink-0 text-amber-500" /><span>{r}</span></p>)}
                    </div>
                  </details>
                )}

                {match.improvementTips && match.improvementTips.length > 0 && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/30">
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-ink"><Lightbulb size={14} className="text-amber-500" /> How to improve this score</p>
                    <ul className="space-y-1.5">
                      {match.improvementTips.map((tip, i) => (
                        <li key={i} className="flex gap-2 text-xs leading-relaxed text-ink/85">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-[11px] leading-relaxed text-muted">These tips do not change the score by themselves. The score updates when your profile changes, and it is still an estimate.</p>
                  </div>
                )}

                <p className="mt-4 text-[11px] leading-relaxed text-muted">Missing information lowers your score rather than being guessed. Update your profile to keep matches accurate.</p>
              </>
            ) : (
              <div className="text-center">
                <span className="mx-auto mb-3 inline-grid h-11 w-11 place-items-center rounded-2xl bg-brand-soft text-brand"><Sparkles size={20} /></span>
                <p className="text-sm font-semibold text-ink">Get your personal match score</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">Add a resume or a few skills to your profile and JOBVANTA will score this job and explain why.</p>
                <Link href="/resume" className="btn btn-primary btn-sm mt-3">Add your resume</Link>
              </div>
            )}
          </section>

          {/* Job details */}
          <section className="card p-5">
            <h2 className="mb-3 font-display text-base font-bold tracking-tight text-ink">Job details</h2>
            <dl className="space-y-3">
              {detailRows.map((row) => {
                const Icon = row.icon;
                return (
                  <div key={row.label} className="flex items-start gap-2.5">
                    <Icon size={15} className="mt-0.5 shrink-0 text-muted" />
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{row.label}</dt>
                      <dd className="text-sm font-medium text-ink">{row.value}</dd>
                    </div>
                  </div>
                );
              })}
            </dl>
          </section>

          {/* Company */}
          <section className="card p-5">
            <h2 className="mb-3 font-display text-base font-bold tracking-tight text-ink">About the company</h2>
            <div className="flex items-center gap-3">
              <CompanyAvatar name={companyName} logoUrl={logoUrl} />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{companyName}</p>
                {company?.industry && <p className="text-xs text-muted">{company.industry}</p>}
              </div>
            </div>
            {company?.description && <p className="mt-3 text-xs leading-relaxed text-muted line-clamp-5">{company.description}</p>}
            {company?.website && (
              <a href={company.website} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">Visit company website <ExternalLink size={12} /></a>
            )}
            {isRemoteJob && (
              <p className="mt-2">
                <Link href={`/nomad/companies/${companySlug(companyName)}`} className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
                  View {companyName} remote company page →
                </Link>
              </p>
            )}
            {company?.location && <p className="mt-2 text-xs text-muted">Headquarters: {company.location}{company.size ? ` · ${company.size} employees` : ''}</p>}
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
