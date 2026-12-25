import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BellRing, Clock, Globe, PlusCircle } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { getNomadOverview, getNomadWeekly } from '@/lib/nomad';
import { AppShell } from '@/components/AppShell';
import { JobCard } from '@/components/JobCard';
import { PublicNomadHeader } from '@/components/PublicNomadHeader';
import { EmptyState, PageHeader } from '@/components/ui';
import { timeAgo } from '@/lib/utils';
import { companySlug } from '@/lib/company';

export const metadata: Metadata = {
  title: 'New remote jobs this week · Nomad Center',
  description:
    'New remote-only jobs added to JOBVANTA in the last 7 days. Real listings from remote-first job boards and company career sites, with remote eligibility labels and stated pay.',
  alternates: { canonical: '/nomad/weekly' },
  openGraph: {
    title: 'New remote jobs this week | JOBVANTA',
    description: 'Remote-only jobs added in the last 7 days, with real eligibility labels and stated pay.',
    url: '/nomad/weekly',
    type: 'website',
  },
};
export const dynamic = 'force-dynamic';

export default async function NomadWeeklyPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const rawShow = Number(Array.isArray(sp.show) ? sp.show[0] : sp.show);
  const show = Number.isFinite(rawShow) && rawShow > 0 ? Math.min(120, Math.max(48, Math.round(rawShow))) : 48;
  const user = await getCurrentUser();
  if (user?.role === 'EMPLOYER') redirect('/employer');
  if (user?.role === 'ADMIN') redirect('/admin');
  const signedIn = Boolean(user);
  const [weekly, overview] = await Promise.all([getNomadWeekly(user, show), getNomadOverview()]);
  const { summary, jobs } = weekly;
  const loginHref = `/login?next=${encodeURIComponent('/nomad/weekly')}`;

  const content = (
    <>
      <PageHeader
        eyebrow="Weekly remote update"
        title="New remote jobs this week"
        description="Remote-only listings added to JOBVANTA in the last 7 days. The automatic job updater reads live job feeds, so new remote roles appear here as soon as they are found."
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-card p-4 shadow-soft">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Added this week</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-ink">{summary.newThisWeek.toLocaleString()}</p>
          <p className="mt-0.5 text-[11px] text-muted">new remote listings in the last 7 days</p>
        </div>
        <div className="rounded-2xl border border-line bg-card p-4 shadow-soft">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Added in last 24h</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-ink">{summary.newToday.toLocaleString()}</p>
          <p className="mt-0.5 text-[11px] text-muted">new remote listings in the last day</p>
        </div>
        <div className="rounded-2xl border border-line bg-card p-4 shadow-soft">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">State pay</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-ink">{summary.newWithPay.toLocaleString()}</p>
          <p className="mt-0.5 text-[11px] text-muted">of the new listings include a pay range</p>
        </div>
        <div className="rounded-2xl border border-line bg-card p-4 shadow-soft">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Last checked</p>
          <p className="mt-1 flex items-center gap-1.5 font-display text-lg font-extrabold text-ink">
            <Clock size={16} className="text-brand" /> {overview.lastUpdatedAt ? timeAgo(overview.lastUpdatedAt) : 'Not yet'}
          </p>
          <p className="mt-1 text-[11px] text-muted">listings are rechecked by the automatic updater</p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-ink">
              {summary.newThisWeek.toLocaleString()} new remote job{summary.newThisWeek === 1 ? '' : 's'} this week
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {signedIn && (
                <Link href="/nomad/following" className="text-xs font-bold text-brand hover:underline">Followed companies →</Link>
              )}
              <Link href="/nomad" className="text-xs font-bold text-brand hover:underline">Browse all remote jobs →</Link>
            </div>
          </div>
          {jobs.length > 0 ? (
            <>
              <div className="stagger grid gap-4 md:grid-cols-2">
                {jobs.map((job) => <JobCard key={job.id} job={job} />)}
              </div>
              {summary.newThisWeek > jobs.length && (
                <div className="mt-4 flex flex-col items-center gap-2 text-center">
                  <p className="text-xs text-muted">
                    Showing the {jobs.length} newest remote listings added this week of {summary.newThisWeek.toLocaleString()}. Open the Nomad Center to filter the rest.
                  </p>
                  {jobs.length < 120 && (
                    <Link href={`/nomad/weekly?show=${Math.min(120, show + 24)}`} className="btn btn-secondary btn-sm">
                      Load more remote jobs
                    </Link>
                  )}
                </div>
              )}
            </>
          ) : (
            <EmptyState
              icon={Globe}
              title="No new remote jobs in the last 7 days"
              description="New remote roles appear here as the automatic updater reads the job feeds. You can also browse all active remote jobs in the Nomad Center."
              action={<Link href="/nomad" className="btn btn-primary btn-sm">Open Nomad Center</Link>}
            />
          )}
        </div>

        <aside className="space-y-5">
          <div className="card p-5">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-ink"><BellRing size={14} className="text-brand" /> Get these by alert</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Create a remote alert in the Nomad Center and get a notification when newly discovered remote jobs match it. Signed-in users with remote alerts also get a weekly email digest when email delivery is set up.
            </p>
            <Link href={signedIn ? '/nomad' : loginHref} className="btn btn-primary btn-sm mt-3">
              {signedIn ? 'Create a remote alert' : 'Sign in to get alerts'}
            </Link>
          </div>

          {summary.topCompanies.length > 0 && (
            <div className="card p-5">
              <h3 className="font-display text-sm font-bold text-ink">Hiring remote this week</h3>
              <ul className="mt-3 space-y-1">
                {summary.topCompanies.map((company) => (
                  <li key={company.name} className="flex items-center justify-between gap-2 text-xs">
                    <Link href={`/nomad/companies/${companySlug(company.name)}`} className="truncate text-muted hover:text-brand hover:underline">{company.name}</Link>
                    <span className="shrink-0 font-semibold text-ink">{company.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {summary.topSkills.length > 0 && (
            <div className="card p-5">
              <h3 className="font-display text-sm font-bold text-ink">Top skills in new remote roles</h3>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {summary.topSkills.map((item) => (
                  <span key={item.skill} className="rounded-md bg-soft px-2 py-0.5 text-[11px] font-medium text-muted">
                    {item.skill} <span className="opacity-70">· {item.count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {summary.topSources.length > 0 && (
            <div className="card p-5">
              <h3 className="font-display text-sm font-bold text-ink">New listings by source</h3>
              <ul className="mt-3 space-y-2 text-xs">
                {summary.topSources.map((source) => (
                  <li key={source.source} className="flex items-center justify-between gap-2">
                    <span className="truncate text-muted">{source.name || source.source}</span>
                    <span className="shrink-0 font-semibold text-ink">{source.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="card p-5">
            <p className="font-display text-sm font-bold text-ink">Nomad Center</p>
            <div className="mt-2 space-y-1.5 text-xs">
              <Link href="/nomad" className="block font-semibold text-brand hover:underline">All remote jobs →</Link>
              <Link href="/nomad#nomad-pay" className="block font-semibold text-brand hover:underline">Remote pay insights →</Link>
            </div>
          </div>
        </aside>
      </div>
      <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-xs text-muted">
        <PlusCircle size={12} /> Every listing on this page is real and marked remote by its source. Hybrid and on-site roles never appear here.
      </p>
    </>
  );

  if (user) return <AppShell user={user}>{content}</AppShell>;

  return (
    <div className="min-h-screen bg-canvas">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-brand focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>
      <PublicNomadHeader loginHref={loginHref} />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8 lg:py-8">
        {content}
      </main>
    </div>
  );
}
