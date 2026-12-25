import Link from 'next/link';
import {
  ArrowRight, Bot, BriefcaseBusiness, CheckCircle2, ClipboardList, Compass, FileSearch, FileText, ShieldCheck, Sparkles, Target, Users, Zap,
} from 'lucide-react';
import { getLandingStats, searchJobs } from '@/lib/jobs/search';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { JobCard } from '@/components/JobCard';
import { MatchRing } from '@/components/ui';

export const dynamic = 'force-dynamic';

const FEATURES = [
  { icon: FileSearch, title: 'AI resume parsing', text: 'Upload a PDF, DOCX, or TXT resume. JOBVANTA reads your skills, experience, education, and certifications — then builds your profile in seconds.' },
  { icon: Target, title: 'Honest match scores', text: 'Every score shows its breakdown: required skills you have, gaps to close, experience, education, location, and salary fit.' },
  { icon: Compass, title: 'Jobs from real sources', text: 'Roles come from company career sites and public job APIs, with the source and original listing linked on every card. No fake listings. No scraping.' },
  { icon: Bot, title: 'AI career assistant', text: 'Ask questions in plain English. Get real jobs from the database, skill-gap advice, interview prep, and next steps.' },
  { icon: ClipboardList, title: 'Application tracker', text: 'Track saved jobs, applications, interviews, offers, notes, deadlines, and recruiter messages in one organized board.' },
  { icon: Sparkles, title: 'AI writing tools', text: 'Create tailored cover letters, recruiter messages, interview answers, and resume improvements for each role you target.' },
];

const STEPS = [
  { n: '01', title: 'Build your profile', text: 'Upload your resume and JOBVANTA extracts a structured profile you can edit. No resume? Use the guided builder.' },
  { n: '02', title: 'See your matches', text: 'Your home feed ranks live jobs by fit and groups them into useful feeds: remote, entry-level, no experience, internships, high-paying, and more.' },
  { n: '03', title: 'Apply with confidence', text: 'Generate a tailored cover letter, prep for interviews, apply on the employer site, and mark it applied — all in one flow.' },
  { n: '04', title: 'Track every step', text: 'Move applications from saved to hired, set reminders, and keep recruiter details together so nothing slips.' },
];

export default async function LandingPage() {
  const [stats, featured] = await Promise.all([
    getLandingStats().catch(() => ({ activeJobs: 0, companies: 0, sources: 0, locations: 0 })),
    searchJobs({ sort: 'recent', limit: 3 }, null).catch(() => ({ jobs: [], total: 0, page: 1, pages: 0, sort: 'recent' as const, profileUsed: false })),
  ]);
  const liveJobs = featured.jobs;

  return (
    <div className="min-h-screen overflow-x-hidden bg-canvas">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Logo />
          <nav className="hidden items-center gap-7 text-sm font-medium text-muted md:flex" aria-label="Landing">
            <Link href="/nomad" className="font-semibold text-emerald-700 transition-colors hover:text-ink dark:text-emerald-300">Remote jobs</Link>
            <a href="#features" className="transition-colors hover:text-ink">Features</a>
            <a href="#how-it-works" className="transition-colors hover:text-ink">How it works</a>
            <a href="#jobs" className="transition-colors hover:text-ink">Live jobs</a>
            <a href="#employers" className="transition-colors hover:text-ink">For employers</a>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/login" className="btn btn-ghost btn-sm hidden sm:inline-flex">Sign in</Link>
            <Link href="/register" className="btn btn-primary btn-sm">Get started <ArrowRight size={14} /></Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative">
          <div className="pointer-events-none absolute inset-0 grid-pattern" aria-hidden />
          <div className="pointer-events-none absolute left-1/2 top-[-180px] h-[480px] w-[820px] max-w-full -translate-x-1/2 rounded-full bg-brand-500/15 blur-[110px]" aria-hidden />
          <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:px-8">
            <div className="animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-soft px-3.5 py-1.5 text-xs font-bold text-brand dark:border-brand-800">
                <Sparkles size={14} /> AI-powered job discovery that shows its work
              </span>
              <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.04em] text-ink sm:text-5xl lg:text-[3.6rem]">
                Find work that <span className="gradient-text">fits you.</span>
                <br />Not just any job.
              </h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
                JOBVANTA turns your resume into a searchable profile, discovers real roles from company career sites and public job feeds, and shows you the best matches — with the reasoning behind every score.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/register" className="btn btn-primary btn-lg">
                  <BriefcaseBusiness size={19} /> Find my next job — free
                </Link>
                <Link href="/register?role=employer" className="btn btn-secondary btn-lg">
                  <Users size={19} /> I&apos;m hiring
                </Link>
              </div>
              <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
                {['Free core job search', 'No fake listings', 'Your data stays private'].map((t) => (
                  <li key={t} className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={16} className="text-emerald-500" /> {t}
                  </li>
                ))}
              </ul>
              {stats.activeJobs > 0 && (
                <dl className="mt-10 grid max-w-lg grid-cols-2 gap-4 sm:grid-cols-4">
                  {[
                    { label: 'Live jobs', value: stats.activeJobs.toLocaleString() },
                    { label: 'Companies', value: stats.companies.toLocaleString() },
                    { label: 'Job sources', value: stats.sources.toLocaleString() },
                    { label: 'Countries', value: stats.locations.toLocaleString() },
                  ].map((s) => (
                    <div key={s.label}>
                      <dt className="text-xs font-medium text-muted">{s.label}</dt>
                      <dd className="font-display text-2xl font-extrabold tracking-tight text-ink">{s.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            {/* Hero product panel using real listings */}
            <div className="relative mx-auto min-w-0 w-full max-w-lg animate-fade-up lg:max-w-none" style={{ animationDelay: '0.12s' }}>
              <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-brand-500/20 via-indigo-500/10 to-emerald-400/20 blur-2xl" aria-hidden />
              <div className="relative rounded-[1.75rem] border border-line bg-card p-5 shadow-pop sm:p-6">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">Your match feed</p>
                    <p className="font-display text-lg font-extrabold tracking-tight text-ink">Built from your resume</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" /></span>
                    Live feed
                  </span>
                </div>

                <div className="rounded-2xl border border-line bg-soft/60 p-4">
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white"><FileText size={18} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink">Resume understood</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted">Skills, experience, education, and certifications become one structured profile.</p>
                    </div>
                    <MatchRing score={100} size={40} stroke={4} className="shrink-0 [&_span:last-child]:hidden" />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {['Skills', 'Experience', 'Education', 'Certifications', 'ATS tips'].map((t) => (
                      <span key={t} className="rounded-md border border-line bg-card px-2 py-0.5 text-[11px] font-medium text-muted">{t}</span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 space-y-2.5">
                  {liveJobs.length > 0 ? (
                    liveJobs.map((job) => (
                      <div key={job.id} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3 transition-colors hover:border-brand/30">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-indigo-600 font-display text-xs font-bold text-white">{job.companyName.slice(0, 2).toUpperCase()}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">{job.title}</p>
                          <p className="truncate text-xs text-muted">{job.companyName} · {job.location}</p>
                        </div>
                        <span className="hidden shrink-0 rounded-lg bg-brand-soft px-2 py-1 text-[10px] font-bold text-brand sm:inline">{job.sourceName?.split(' ')[0] || 'Direct'}</span>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-2xl border border-dashed border-line p-5 text-center text-sm text-muted">
                      Live roles appear here after the discovery worker runs.
                    </div>
                  )}
                </div>
                <div className="mt-4 flex items-center justify-between rounded-xl bg-brand-soft px-4 py-3">
                  <p className="text-xs font-semibold text-brand">Ranked by fit, not by who paid the most.</p>
                  <Link href="/register" className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">Try it <ArrowRight size={13} /></Link>
                </div>
              </div>
              <div className="absolute -bottom-5 -left-4 hidden animate-float items-center gap-2 rounded-2xl border border-line bg-card px-4 py-3 shadow-pop sm:flex">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300"><ShieldCheck size={16} /></span>
                <div>
                  <p className="text-xs font-bold text-ink">Official sources only</p>
                  <p className="text-[10px] text-muted">Every job links to its origin</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="eyebrow">Everything in one place</p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">From resume to offer, less busywork.</h2>
            <p className="mt-4 text-base leading-relaxed text-muted">Six connected tools that help you discover, apply, and follow up — without spreadsheets or guesswork.</p>
          </div>
          <div className="stagger mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <article key={f.title} className="group rounded-2xl border border-line bg-card p-6 shadow-soft transition-all hover:-translate-y-1 hover:border-brand/30 hover:shadow-pop">
                  <span className="mb-4 inline-grid h-11 w-11 place-items-center rounded-xl bg-brand-soft text-brand transition-colors group-hover:bg-brand group-hover:text-white">
                    <Icon size={21} />
                  </span>
                  <h3 className="font-display text-lg font-bold tracking-tight text-ink">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{f.text}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="scroll-mt-20 border-y border-line bg-card/60">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="eyebrow">How it works</p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">Four steps to a smarter search.</h2>
            </div>
            <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <div key={s.n} className="relative rounded-2xl border border-line bg-card p-6 shadow-soft">
                  <span className="font-display text-4xl font-extrabold tracking-tight text-brand-200 dark:text-brand-800">{s.n}</span>
                  {i < STEPS.length - 1 && <ArrowRight size={18} className="absolute right-[-13px] top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-line bg-card p-0.5 text-muted lg:block" />}
                  <h3 className="mt-3 font-display text-lg font-bold tracking-tight text-ink">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{s.text}</p>
                </div>
              ))}
            </div>
            <div className="mt-12 flex flex-wrap items-center justify-center gap-4">
              <Link href="/register" className="btn btn-primary btn-lg">Create your free account <ArrowRight size={18} /></Link>
              <Link href="/login?next=/jobs" className="btn btn-secondary btn-lg">Browse jobs first</Link>
            </div>
          </div>
        </section>

        {/* Live jobs */}
        {liveJobs.length > 0 && (
          <section id="jobs" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="eyebrow">Live right now</p>
                <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">Freshly discovered roles.</h2>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">Real openings pulled from official job APIs and company career sites. Sign in to see your personal match score for each one.</p>
              </div>
              <Link href="/login?next=/jobs" className="btn btn-secondary shrink-0">See all {stats.activeJobs.toLocaleString()} jobs <ArrowRight size={16} /></Link>
            </div>
            <div className="stagger mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {liveJobs.map((job) => <JobCard key={job.id} job={job} />)}
            </div>
          </section>
        )}

        {/* Employers */}
        <section id="employers" className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8">
          <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-900 via-brand-950 to-indigo-950 px-6 py-10 text-white shadow-pop sm:px-10 sm:py-14 lg:px-14">
            <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-500/30 blur-3xl" aria-hidden />
            <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-emerald-400/20 blur-3xl" aria-hidden />
            <div className="relative grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr]">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold"><Users size={13} /> For employers</span>
                <h2 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">Hiring? Meet candidates who already fit.</h2>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
                  Post a job in minutes, review real applicants with their resume profiles, and search candidates who have chosen to be discoverable. Contact messages go straight to their notification inbox.
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Link href="/register?role=employer" className="btn bg-white text-slate-900 hover:bg-slate-100">Post a job <ArrowRight size={16} /></Link>
                  <Link href="/login" className="btn border border-white/20 bg-white/5 text-white hover:bg-white/10">Employer sign in</Link>
                </div>
              </div>
              <div className="grid gap-3">
                {[
                  { icon: BriefcaseBusiness, title: 'Post unlimited job listings', text: 'Structured fields for salary, workplace type, skills, and requirements.' },
                  { icon: ClipboardList, title: 'Manage applicants in one pipeline', text: 'Move candidates through stages, keep notes, and review resumes.' },
                  { icon: FileSearch, title: 'Search opted-in candidates', text: 'Filter by skills, experience, and location with full consent controls.' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-white"><Icon size={17} /></span>
                      <div>
                        <p className="text-sm font-bold">{item.title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-white/60">{item.text}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Trust */}
        <section className="border-t border-line bg-card/60">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-3 lg:px-8">
            <div>
              <p className="eyebrow">Built on honesty</p>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-ink">Real jobs. Real sources. Clear limits.</h2>
            </div>
            <div className="space-y-4 text-sm leading-relaxed text-muted">
              <p><strong className="text-ink">No invented listings or scores.</strong> Every job comes from an official API, a company career site, or an employer on JOBVANTA. Match scores are labeled estimates calculated from the profile you control, and each one shows its breakdown.</p>
              <p><strong className="text-ink">External applications stay external.</strong> When a listing lives on an employer site, JOBVANTA opens that site and lets you record the application. JOBVANTA never claims to submit an application it did not send.</p>
            </div>
            <div className="space-y-4 text-sm leading-relaxed text-muted">
              <p><strong className="text-ink">Respect for job boards.</strong> JOBVANTA does not scrape LinkedIn or Indeed. Optional feeds such as Adzuna and USAJOBS activate only when you add your own API credentials.</p>
              <p><strong className="text-ink">Privacy by default.</strong> Resumes are stored privately. Employers can see your profile in candidate search only when you turn on discoverability, and you can export or delete your data at any time.</p>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6">
          <span className="mx-auto mb-5 inline-grid h-14 w-14 place-items-center rounded-2xl bg-brand text-white shadow-[0_16px_40px_-10px_rgba(36,87,230,0.6)]"><Zap size={26} /></span>
          <h2 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">Your next role is closer than it looks.</h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-muted">Upload your resume, set your preferences, and let JOBVANTA do the sorting. Free to start.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/register" className="btn btn-primary btn-lg">Get started free <ArrowRight size={18} /></Link>
            <Link href="/login" className="btn btn-secondary btn-lg">Sign in</Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6 lg:px-8">
          <Logo />
          <p className="text-xs text-muted">© {new Date().getFullYear()} JOBVANTA. Real jobs from real sources.</p>
          <div className="flex items-center gap-4 text-xs font-medium text-muted">
            <Link href="/login?next=/jobs" className="hover:text-ink">Jobs</Link>
            <Link href="/login" className="hover:text-ink">Sign in</Link>
            <Link href="/register" className="hover:text-ink">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
