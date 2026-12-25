import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowRight, BadgeDollarSign, BriefcaseBusiness, Clock, Compass, FileText, GraduationCap, MapPin, Rocket, ShieldCheck, Sparkles, Target, Wifi, Wrench,
} from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { FEED_CATEGORY_IDS, getFeed, type FeedCategoryId } from '@/lib/jobs/search';
import { AppShell } from '@/components/AppShell';
import { JobCard } from '@/components/JobCard';
import { Alert, EmptyState, MatchRing } from '@/components/ui';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';

const CATEGORIES: Array<{ id: FeedCategoryId; label: string; short: string; icon: typeof Sparkles; tone: string }> = [
  { id: 'best', label: 'Best Matches', short: 'Ranked for you', icon: Sparkles, tone: 'bg-brand-soft text-brand' },
  { id: 'recent', label: 'Recent Jobs', short: 'Newly discovered', icon: Clock, tone: 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300' },
  { id: 'near', label: 'Near Me', short: 'In your area', icon: MapPin, tone: 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300' },
  { id: 'remote', label: 'Remote Opportunities', short: 'Work from anywhere', icon: Wifi, tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300' },
  { id: 'entry', label: 'Entry-Level Jobs', short: 'Start your career', icon: GraduationCap, tone: 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300' },
  { id: 'no-experience', label: 'No Experience Required', short: 'Learn while you earn', icon: Rocket, tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300' },
  { id: 'internships', label: 'Internships', short: 'Get real experience', icon: BriefcaseBusiness, tone: 'bg-cyan-50 text-cyan-600 dark:bg-cyan-950/50 dark:text-cyan-300' },
  { id: 'apprenticeships', label: 'Apprenticeships', short: 'Earn and learn', icon: Wrench, tone: 'bg-orange-50 text-orange-600 dark:bg-orange-950/50 dark:text-orange-300' },
  { id: 'high-paying', label: 'High-Paying Jobs', short: '$70,000+ roles', icon: BadgeDollarSign, tone: 'bg-teal-50 text-teal-600 dark:bg-teal-950/50 dark:text-teal-300' },
  { id: 'skills', label: 'Jobs Matching My Skills', short: 'Based on your skills', icon: Target, tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300' },
  { id: 'may-qualify', label: 'Jobs I May Qualify For', short: 'Adjacent roles to try', icon: ShieldCheck, tone: 'bg-lime-50 text-lime-700 dark:bg-lime-950/50 dark:text-lime-300' },
];

function profileCompletion(user: Awaited<ReturnType<typeof requireUser>>) {
  const p = user.profile;
  const checks = [
    { label: 'Add a professional summary', done: Boolean(p.summary.trim()) },
    { label: 'Add at least 3 skills', done: p.skills.length >= 3 },
    { label: 'Add work experience', done: p.experience.length > 0 },
    { label: 'Add education', done: p.education.length > 0 },
    { label: 'Set your desired job title', done: Boolean(p.desiredTitle.trim()) },
    { label: 'Add your location', done: Boolean(p.location || user.location) },
    { label: 'Set work preferences', done: p.workPreference !== 'ANY' || p.employmentTypes.length > 0 || p.preferredLocations.length > 0 },
  ];
  const done = checks.filter((c) => c.done).length;
  return { pct: Math.round((done / checks.length) * 100), missing: checks.filter((c) => !c.done).map((c) => c.label), done };
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ tab?: string; welcome?: string }> }) {
  const user = await requireUser();
  if (user.role === 'EMPLOYER') redirect('/employer');
  if (user.role === 'ADMIN') redirect('/admin');
  const sp = await searchParams;
  const tab: FeedCategoryId = sp.tab && (FEED_CATEGORY_IDS as readonly string[]).includes(sp.tab) ? (sp.tab as FeedCategoryId) : 'best';
  const [feed, recent, bestPeek] = await Promise.all([
    getFeed(user, tab, tab === 'best' ? 6 : 9),
    getFeed(user, 'recent', 3),
    getFeed(user, 'best', 3),
  ]);
  const activeMeta = CATEGORIES.find((c) => c.id === tab) ?? CATEGORIES[0]!;
  const completion = profileCompletion(user);
  const hasProfile = user.profile.skills.length > 0 || user.profile.summary.length > 0 || user.profile.experience.length > 0;
  const firstName = user.name.split(' ')[0] || 'there';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <AppShell user={user}>
      {sp.welcome === '1' && (
        <Alert tone="info" className="mb-5">
          Welcome to JOBVANTA, {firstName}! Start by uploading your resume or building one — it takes about a minute and unlocks personalized matches.
        </Alert>
      )}

      {/* Hero greeting */}
      <section className="relative mb-7 overflow-hidden rounded-3xl border border-line bg-card p-6 shadow-soft sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-brand-500/10 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 right-1/3 h-56 w-56 rounded-full bg-emerald-400/10 blur-3xl" aria-hidden />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">{greeting}, {firstName}</p>
            <h1 className="mt-2 font-display text-2xl font-extrabold leading-tight tracking-[-0.03em] text-ink sm:text-[2rem]">
              {hasProfile ? (
                <>Your next role is waiting. <span className="gradient-text">Here&apos;s what fits.</span></>
              ) : (
                <>Let&apos;s find work that <span className="gradient-text">actually fits you.</span></>
              )}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
              {hasProfile
                ? 'Your matches are ranked for your skills, experience, and preferences. Open any job to see the exact breakdown and close any gaps.'
                : 'Upload your resume or add your skills so JOBVANTA can rank real jobs for you and explain every match.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              {!hasProfile ? (
                <>
                  <Link href="/resume" className="btn btn-primary"><FileText size={16} /> Upload your resume</Link>
                  <Link href="/jobs" className="btn btn-secondary"><Compass size={16} /> Browse all jobs</Link>
                </>
              ) : (
                <>
                  <Link href="/resume" className="btn btn-primary"><FileText size={16} /> Update resume</Link>
                  <Link href="/assistant" className="btn btn-secondary"><Sparkles size={16} /> Ask the assistant</Link>
                </>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-4 rounded-2xl border border-line bg-soft/70 p-4">
            <MatchRing score={completion.pct} size={74} stroke={7} />
            <div className="max-w-[200px]">
              <p className="font-display text-sm font-bold text-ink">Profile strength</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                {completion.pct >= 85 ? 'Great — your profile is ready to match.' : `${completion.done} of 7 profile steps done.`}
              </p>
              {completion.missing.length > 0 && (
                <Link href="/resume" className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
                  {completion.missing.length} step{completion.missing.length === 1 ? '' : 's'} left <ArrowRight size={12} />
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Category shortcuts */}
      <section className="mb-8" aria-label="Job feeds">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-base font-bold tracking-tight text-ink">Explore your job feeds</h2>
          <div className="flex items-center gap-4">
            <Link href="/nomad" className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-300">Nomad Center <ArrowRight size={13} /></Link>
            <Link href="/jobs" className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">Advanced search <ArrowRight size={13} /></Link>
          </div>
        </div>
        <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-4 xl:grid-cols-6">
          {CATEGORIES.map((c) => {
            const Icon = c.icon;
            const active = tab === c.id;
            return (
              <Link
                key={c.id}
                href={c.id === 'best' ? '/home' : `/home?tab=${c.id}`}
                className={cn(
                  'group flex min-w-[168px] items-center gap-3 rounded-2xl border p-3 transition-all',
                  active ? 'border-brand bg-brand-soft shadow-sm' : 'border-line bg-card hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-soft',
                )}
                aria-current={active ? 'page' : undefined}
              >
                <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl', c.tone)}><Icon size={17} /></span>
                <span className="min-w-0">
                  <span className={cn('block truncate text-xs font-bold', active ? 'text-brand' : 'text-ink')}>{c.label}</span>
                  <span className="block truncate text-[11px] text-muted">{c.short}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-8">
          {/* Active feed */}
          <section>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="section-title flex items-center gap-2">{activeMeta.label}</h2>
                <p className="mt-1 text-sm text-muted">
                  {tab === 'best' && 'Ranked by how well each job matches your profile.'}
                  {tab === 'recent' && 'The newest active listings discovered by JOBVANTA.'}
                  {tab === 'near' && 'Roles that mention your location.'}
                  {tab === 'remote' && 'Roles marked as remote by the source.'}
                  {tab === 'entry' && 'Roles for people starting or restarting their careers.'}
                  {tab === 'no-experience' && 'Listings that state no prior experience is needed.'}
                  {tab === 'internships' && 'Internship listings from official sources.'}
                  {tab === 'apprenticeships' && 'Apprenticeship and earn-and-learn listings.'}
                  {tab === 'high-paying' && 'Active roles with a listed salary of $70,000 or more per year.'}
                  {tab === 'skills' && 'Roles whose required skills overlap with yours.'}
                  {tab === 'may-qualify' && 'Adjacent roles you may qualify for with some transferable skills.'}
                </p>
              </div>
              <Link href="/matches" className="btn btn-secondary btn-sm">See all matches <ArrowRight size={13} /></Link>
            </div>
            {feed.jobs.length > 0 ? (
              <div className="stagger grid gap-4 md:grid-cols-2">
                {feed.jobs.map((job) => <JobCard key={job.id} job={job} />)}
              </div>
            ) : (
              <EmptyState
                icon={activeMeta.icon}
                title={feed.message ? 'Nothing here yet' : 'No jobs in this feed right now'}
                description={feed.message || 'New listings arrive as JOBVANTA refreshes its official sources. Try another feed or broaden your search.'}
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    {tab !== 'recent' && <Link href="/home?tab=recent" className="btn btn-primary btn-sm">See recent jobs</Link>}
                    {!hasProfile && <Link href="/resume" className="btn btn-secondary btn-sm">Add your resume</Link>}
                  </div>
                }
              />
            )}
            {feed.jobs.length >= 6 && (
              <div className="mt-5 flex justify-center">
                <Link href={tab === 'best' ? `/jobs?sort=match` : tab === 'recent' ? '/jobs' : `/jobs?category=${tab}`} className="btn btn-secondary">
                  View more in {activeMeta.label} <ArrowRight size={15} />
                </Link>
              </div>
            )}
          </section>

          {/* Recently added */}
          {recent.jobs.length > 0 && (
            <section>
              <div className="mb-4 flex items-end justify-between gap-3">
                <div>
                  <h2 className="section-title">Recently discovered</h2>
                  <p className="mt-1 text-sm text-muted">Fresh from company career sites and public job APIs.</p>
                </div>
                <Link href="/jobs" className="text-xs font-bold text-brand hover:underline">Browse all →</Link>
              </div>
              <div className="stagger grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {recent.jobs.map((job) => <JobCard key={job.id} job={job} compact />)}
              </div>
            </section>
          )}
        </div>

        {/* Sidebar */}
        <aside className="space-y-5">
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-ink">Profile snapshot</h3>
              <Link href="/resume" className="text-xs font-bold text-brand hover:underline">Edit</Link>
            </div>
            <div className="space-y-2.5 text-sm">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Desired role</p>
                <p className="truncate font-medium text-ink">{user.profile.desiredTitle || 'Not set yet'}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Location</p>
                <p className="truncate font-medium text-ink">{user.profile.location || user.location || 'Not set yet'}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Skills</p>
                {user.profile.skills.length > 0 ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {user.profile.skills.slice(0, 8).map((s) => <span key={s} className="rounded-md bg-soft px-2 py-0.5 text-[11px] font-medium text-muted">{s}</span>)}
                    {user.profile.skills.length > 8 && <span className="text-[11px] text-muted">+{user.profile.skills.length - 8} more</span>}
                  </div>
                ) : (
                  <p className="font-medium text-muted">None added yet</p>
                )}
              </div>
            </div>
            {completion.missing.length > 0 && (
              <div className="mt-4 rounded-xl bg-soft p-3">
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">Next steps</p>
                <ul className="space-y-1">
                  {completion.missing.slice(0, 3).map((m) => (
                    <li key={m} className="flex items-start gap-1.5 text-xs text-muted"><span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-brand" />{m}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {bestPeek.jobs.length > 0 && tab !== 'best' && (
            <div className="card p-5">
              <h3 className="mb-3 font-display text-sm font-bold text-ink">Top matches for you</h3>
              <div className="space-y-3">
                {bestPeek.jobs.map((job) => (
                  <Link key={job.id} href={`/jobs/${job.id}`} className="group flex items-start gap-2.5 rounded-xl p-2 transition-colors hover:bg-soft">
                    {job.match && <MatchRing score={job.match.score} size={38} stroke={4} className="shrink-0" />}
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-ink group-hover:text-brand">{job.title}</span>
                      <span className="block truncate text-[11px] text-muted">{job.companyName} · {job.location}</span>
                    </span>
                  </Link>
                ))}
              </div>
              <Link href="/matches" className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">View all matches <ArrowRight size={12} /></Link>
            </div>
          )}

          <div className="rounded-2xl border border-line bg-gradient-to-br from-brand-50 to-indigo-50 p-5 dark:from-brand-950/50 dark:to-indigo-950/30">
            <span className="mb-3 inline-grid h-9 w-9 place-items-center rounded-xl bg-brand text-white"><Sparkles size={17} /></span>
            <h3 className="font-display text-sm font-bold text-ink">Not sure what to do next?</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">Ask the AI Career Assistant about your fit, skill gaps, salary targets, or interview prep.</p>
            <Link href="/assistant" className="btn btn-primary btn-sm mt-3">Ask the assistant</Link>
          </div>

          <div className="card p-5">
            <h3 className="font-display text-sm font-bold text-ink">How match scores work</h3>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Scores are estimates from your profile: required skills, experience, education, certifications, location, salary, and preferences. They are not hiring decisions or guarantees. Every job shows its breakdown.
            </p>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
