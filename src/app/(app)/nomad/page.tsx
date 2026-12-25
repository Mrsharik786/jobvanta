import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Globe } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { isProfileMatchable } from '@/lib/jobs/match';
import { COUNTRY_OPTIONS, searchJobs } from '@/lib/jobs/search';
import { buildNomadSearchParams, buildNomadSkillGap, getNomadOverview, nomadFiltersFromQuery } from '@/lib/nomad';
import { getNomadPayInsights } from '@/lib/nomad-insights';
import { AppShell } from '@/components/AppShell';
import { NomadCenter } from '@/components/NomadCenter';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Nomad Center — remote jobs, worldwide and region-friendly',
  description:
    'The Nomad Center is JOBVANTA’s remote-only job hub. Search real remote listings from remote-first job boards and company career sites, filter by remote eligibility, country, currency, and pay, and see live remote pay insights.',
  alternates: { canonical: '/nomad' },
  openGraph: {
    title: 'Nomad Center — remote-only jobs | JOBVANTA',
    description: 'Remote-only jobs with real remote eligibility labels, remote pay insights, and remote-first job sources.',
    url: '/nomad',
    type: 'website',
  },
};
export const dynamic = 'force-dynamic';

export default async function NomadPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (user?.role === 'EMPLOYER') redirect('/employer');
  if (user?.role === 'ADMIN') redirect('/admin');
  const signedIn = Boolean(user);

  const sp = await searchParams;
  const usp = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    if (typeof value === 'string') usp.set(key, value);
  }
  const filters = nomadFiltersFromQuery(usp);
  const canMatch = user ? isProfileMatchable(user.profile) : false;
  const initialParams = buildNomadSearchParams(filters);
  const [initialResult, overview, insights] = await Promise.all([
    searchJobs(initialParams, user),
    getNomadOverview(),
    getNomadPayInsights(),
  ]);
  const skillGap = user ? buildNomadSkillGap(user.profile, overview.topSkills) : null;
  const remotePreferences = user
    ? { remoteOnly: user.profile.remoteOnly, remoteRegion: user.profile.remoteRegion, remoteTimeZone: user.profile.remoteTimeZone }
    : null;
  const countries = COUNTRY_OPTIONS.map(({ value, label }) => ({ value, label }));

  const content = (
    <>
      <PageHeader
        eyebrow="Remote work hub"
        title="Nomad Center"
        description="A space built only for remote work. Every listing here is marked remote by its source, with remote-focused categories, filters, and live pay data."
      />
      <NomadCenter
        initialFilters={JSON.parse(JSON.stringify(filters))}
        initialResult={JSON.parse(JSON.stringify(initialResult))}
        overview={JSON.parse(JSON.stringify(overview))}
        canMatch={canMatch}
        signedIn={signedIn}
        skillGap={JSON.parse(JSON.stringify(skillGap))}
        insights={JSON.parse(JSON.stringify(insights))}
        remotePreferences={JSON.parse(JSON.stringify(remotePreferences))}
        countries={countries}
      />
    </>
  );

  if (user) {
    return <AppShell user={user}>{content}</AppShell>;
  }

  // Public page for visitors who are not signed in. Only public job data is shown.
  return (
    <div className="min-h-screen bg-canvas">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-brand focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Logo />
          <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Nomad Center">
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300 md:inline-flex">
              <Globe size={12} /> Remote work hub
            </span>
            <ThemeToggle />
            <Link href="/login?next=%2Fnomad" className="btn btn-ghost btn-sm">Sign in</Link>
            <Link href="/register" className="btn btn-primary btn-sm">
              Get started <ArrowRight size={14} className="hidden sm:inline" />
            </Link>
          </nav>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8 lg:py-8">
        {content}
        <p className="mt-8 text-center text-xs leading-relaxed text-muted">
          Sign in to unlock match scores, remote alerts, saved searches, and your remote skills gap.{' '}
          <Link href="/register" className="font-bold text-brand hover:underline">Create a free account</Link>
        </p>
      </main>
    </div>
  );
}
