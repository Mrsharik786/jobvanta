import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, BookOpen, Bot, CheckCircle2, ExternalLink, Target, TrendingUp } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { buildSkillPlan } from '@/lib/skill-plan';
import { AppShell } from '@/components/AppShell';
import { EmptyState, PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Skill Plan' };
export const dynamic = 'force-dynamic';

export default async function SkillsPage() {
  const user = await requireUser();
  if (user.role === 'EMPLOYER') redirect('/employer');
  if (user.role === 'ADMIN') redirect('/admin');
  const plan = await buildSkillPlan(user);
  const hasProfileSkills = plan.matched.length > 0 || Boolean(user.profile.skills.length || user.profile.technicalSkills.length || user.profile.professionalSkills.length);

  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Career growth"
        title="Skill plan"
        description="See which skills active JOBVANTA listings ask for in roles like yours, and what to learn next. Based on skills listed in active jobs related to your target role. This shows what local listings ask for, not a guarantee of hiring."
        actions={
          <>
            <Link href="/resume" className="btn btn-secondary btn-sm">Update resume</Link>
            <Link href="/assistant" className="btn btn-soft btn-sm"><Bot size={14} /> Ask the assistant</Link>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="stat-card">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted sm:text-xs">Target role</p>
          <p className="mt-1 truncate font-display text-lg font-extrabold text-ink" title={plan.targetRole || 'Not set'}>{plan.targetRole || 'Not set'}</p>
          <p className="mt-0.5 text-[11px] text-muted">{plan.targetRole ? 'From your profile' : 'Add one in Settings'}</p>
        </div>
        <div className="stat-card">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted sm:text-xs">Listings analyzed</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-ink">{plan.analyzedJobs}</p>
          <p className="mt-0.5 text-[11px] text-muted">{plan.source === 'title' ? 'Title matches' : 'Recent active jobs'}</p>
        </div>
        <div className="stat-card">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted sm:text-xs">Skills to add</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-ink">{plan.gaps.length}</p>
          <p className="mt-0.5 text-[11px] text-muted">Most requested first</p>
        </div>
        <div className="stat-card">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted sm:text-xs">Your skills in demand</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-ink">{plan.matched.length}</p>
          <p className="mt-0.5 text-[11px] text-muted">Listed in these jobs</p>
        </div>
      </div>

      <p className="mb-6 rounded-xl border border-line bg-soft/50 px-4 py-3 text-xs leading-relaxed text-muted">
        <Target size={13} className="mr-1.5 inline text-brand" />
        {plan.note} Demand is the share of analyzed listings that list a skill as required. Preferred-only mentions are counted separately.
      </p>

      {plan.analyzedJobs === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No active listings to analyze yet"
          description="Once jobs are discovered, this page counts the skills they ask for and shows free ways to learn the ones missing from your profile."
          action={<Link href="/jobs" className="btn btn-primary">Browse jobs</Link>}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Skills to add</h2>
              {hasProfileSkills ? null : (
                <Link href="/resume" className="text-xs font-bold text-brand hover:underline">Add your skills so they count</Link>
              )}
            </div>
            {plan.gaps.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title={hasProfileSkills ? 'Your profile covers the top skills in these listings' : 'No skill gaps found in these listings'}
                description="Keep your profile current. New listings arrive with each discovery run, so check back later for changes."
                action={<Link href="/jobs" className="btn btn-secondary btn-sm">Browse matching jobs <ArrowRight size={14} /></Link>}
              />
            ) : (
              <div className="space-y-4">
                {!hasProfileSkills && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                    Your profile does not list skills yet. Add your resume or skills so the plan can tell you which ones you already have. <Link href="/resume" className="font-bold underline">Add your resume</Link>
                  </div>
                )}
                {plan.gaps.map((gap) => (
                  <article key={gap.skill} className="card p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-ink">{gap.skill}</h3>
                      <span className="badge bg-brand-soft text-brand"><TrendingUp size={12} /> {gap.demandPct}% require it</span>
                    </div>
                    <div className="mt-3">
                      <div className="h-2 overflow-hidden rounded-full bg-soft">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(3, Math.min(100, gap.demandPct))}%` }} />
                      </div>
                      <p className="mt-1.5 text-xs text-muted">
                        Required in {gap.requiredCount} of {plan.analyzedJobs} listing{plan.analyzedJobs === 1 ? '' : 's'}
                        {gap.preferredCount > 0 ? ` · preferred in ${gap.preferredCount}` : ''}
                      </p>
                    </div>
                    <div className="mt-3 border-t border-line pt-3">
                      {gap.resources.length > 0 ? (
                        <>
                          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">Free ways to learn</p>
                          <ul className="space-y-1.5">
                            {gap.resources.map((r) => (
                              <li key={r.url}>
                                <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1.5 text-xs font-semibold text-brand hover:underline">
                                  <ExternalLink size={12} className="mt-0.5 shrink-0" />
                                  <span>
                                    {r.title} <span className="font-normal text-muted">· {r.provider}</span>
                                    {r.note ? <span className="block font-normal text-[11px] text-muted">{r.note}</span> : null}
                                  </span>
                                </a>
                              </li>
                            ))}
                          </ul>
                        </>
                      ) : (
                        <p className="text-xs leading-relaxed text-muted">
                          No curated free resource yet. Ask the <Link href="/assistant" className="font-bold text-brand hover:underline">Career Assistant</Link> for ways to learn it, or check your local library.
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <aside className="space-y-5">
            <section className="card p-5">
              <h2 className="mb-3 font-display text-base font-bold tracking-tight text-ink">Your skills in demand</h2>
              {plan.matched.length === 0 ? (
                <p className="text-xs leading-relaxed text-muted">
                  None of your listed skills appear in these listings yet. Add skills on the <Link href="/resume" className="font-bold text-brand hover:underline">Resume</Link> page to see them here.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {plan.matched.map((m) => (
                    <span key={m.skill} className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <CheckCircle2 size={11} /> {m.skill} <span className="text-emerald-700/70 dark:text-emerald-300/70">· {m.count}</span>
                    </span>
                  ))}
                </div>
              )}
            </section>
            <section className="card p-5">
              <h2 className="mb-2 font-display text-base font-bold tracking-tight text-ink">How this plan works</h2>
              <ul className="space-y-2 text-xs leading-relaxed text-muted">
                <li>Counts skills listed on active jobs, weighted between required and preferred mentions.</li>
                <li>Compares them with skills from your profile and experience text.</li>
                <li>Links only to free resources. Confirm the level and language fit before you start.</li>
                <li>Missing a skill is not a rejection. Many roles accept equivalent experience.</li>
              </ul>
            </section>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
