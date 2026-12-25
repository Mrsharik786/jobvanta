import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Building2, Globe, Wallet } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { followedCompanyKeys } from '@/lib/company-follows';
import { companyKey, getNomadCompanyPage } from '@/lib/nomad';
import { REMOTE_SCOPE_LABELS } from '@/lib/remote-prefs';
import { AppShell } from '@/components/AppShell';
import { FollowCompanyButton } from '@/components/FollowCompanyButton';
import { JobCard } from '@/components/JobCard';
import { PublicNomadHeader } from '@/components/PublicNomadHeader';
import { CompanyAvatar, EmptyState } from '@/components/ui';
import { formatMoney, timeAgo } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getNomadCompanyPage(slug, null).catch(() => null);
  if (!data) return { title: 'Remote company not found · Nomad Center' };
  const description = `Remote-only jobs at ${data.name}: ${data.remoteCount} active remote listing${data.remoteCount === 1 ? '' : 's'} with pay, eligibility, and source details from the JOBVANTA Nomad Center.`;
  return {
    title: `${data.name} remote jobs · Nomad Center`,
    description,
    alternates: { canonical: `/nomad/companies/${data.slug}` },
    openGraph: { title: `${data.name} remote jobs | JOBVANTA`, description, url: `/nomad/companies/${data.slug}`, type: 'website' },
  };
}

export default async function NomadCompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const rawShow = Number(Array.isArray(sp.show) ? sp.show[0] : sp.show);
  const show = Number.isFinite(rawShow) && rawShow > 0 ? Math.min(150, Math.max(48, Math.round(rawShow))) : 48;
  const user = await getCurrentUser();
  if (user?.role === 'EMPLOYER') redirect('/employer');
  if (user?.role === 'ADMIN') redirect('/admin');
  const signedIn = Boolean(user);
  const data = await getNomadCompanyPage(slug, user, { limit: show });
  if (!data) notFound();

  const followed = user ? (await followedCompanyKeys(user.id)).includes(companyKey(data.name)) : false;
  const loginHref = `/login?next=${encodeURIComponent(`/nomad/companies/${data.slug}`)}`;
  // Use the shortest matched name so the filter also finds longer variants
  // such as "Acme" and "Acme Inc" or "Acme.com" on the same page.
  const filterName = [...data.companyNames].sort((a, b) => a.length - b.length || a.localeCompare(b))[0] ?? data.name;
  const filterHref = `/nomad?company=${encodeURIComponent(filterName)}`;
  const payCoverage = data.remoteCount > 0 ? Math.round((data.withPay / data.remoteCount) * 100) : 0;
  const median =
    data.medianMin != null && data.medianMax != null
      ? `${formatMoney(data.medianMin)} – ${formatMoney(data.medianMax)}`
      : data.medianMin != null || data.medianMax != null
        ? formatMoney(data.medianMin ?? data.medianMax)
        : null;
  const scopeOrder = ['WORLDWIDE', 'REGION', 'COUNTRY', 'UNKNOWN'] as const;

  const content = (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/nomad" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-ink">
          <ArrowLeft size={15} /> Back to Nomad Center
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          {signedIn && (
            <Link href="/nomad/following" className="text-xs font-bold text-brand hover:underline">Companies you follow →</Link>
          )}
          <Link href="/nomad/weekly" className="text-xs font-bold text-brand hover:underline">New remote jobs this week →</Link>
        </div>
      </div>

      <section className="relative mb-6 overflow-hidden rounded-3xl border border-line bg-card p-6 shadow-soft sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-emerald-400/10 blur-3xl" aria-hidden />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <CompanyAvatar name={data.name} size="lg" className="sm:h-16 sm:w-16" />
            <div className="min-w-0">
              <span className="badge bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"><Globe size={12} /> Remote company profile</span>
              <h1 className="mt-2 font-display text-2xl font-extrabold leading-tight tracking-[-0.03em] text-ink sm:text-[2rem]">{data.name}</h1>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                Active remote-only listings at {data.name}, built from real job feeds and company career pages. Hybrid and on-site roles never appear on this page.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <FollowCompanyButton companyName={data.name} initialFollowed={followed} signedIn={signedIn} loginHref={loginHref} />
            <Link href={filterHref} className="btn btn-primary btn-sm">Filter in Nomad Center</Link>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-line bg-soft/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Active remote jobs</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-ink">{data.remoteCount.toLocaleString()}</p>
            <p className="mt-0.5 text-[11px] text-muted">{data.sources.length} source{data.sources.length === 1 ? '' : 's'}</p>
          </div>
          <div className="rounded-2xl border border-line bg-soft/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Remote jobs with pay</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-ink">{data.withPay.toLocaleString()}</p>
            <p className="mt-0.5 text-[11px] text-muted">{payCoverage}% state a pay range</p>
          </div>
          <div className="rounded-2xl border border-line bg-soft/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Median stated pay</p>
            <p className="mt-1 font-display text-lg font-extrabold text-ink">{median ?? 'Not stated'}</p>
            <p className="mt-0.5 text-[11px] text-muted">{median ? 'per year in USD, from paid listings' : 'no paid listings yet'}</p>
          </div>
          <div className="rounded-2xl border border-line bg-soft/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Worldwide roles</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-ink">{data.scopeCounts.WORLDWIDE.toLocaleString()}</p>
            <p className="mt-0.5 text-[11px] text-muted">{data.newestAt ? `Newest listing ${timeAgo(data.newestAt)}` : 'no listings yet'}</p>
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Open remote roles at {data.name}</h2>
            <span className="text-xs text-muted">
              {data.jobs.length === data.remoteCount ? `${data.remoteCount} shown` : `Showing ${data.jobs.length} of ${data.remoteCount}`}
            </span>
          </div>
          {data.jobs.length > 0 ? (
            <>
              <div className="stagger grid gap-4 md:grid-cols-2">
                {data.jobs.map((job) => <JobCard key={job.id} job={job} />)}
              </div>
              {data.remoteCount > data.jobs.length && (
                <div className="mt-4 flex flex-col items-center gap-1.5">
                  <Link href={`?show=${Math.min(150, show + 24)}`} className="btn btn-secondary btn-sm">
                    Load more remote jobs
                  </Link>
                  <p className="text-[11px] text-muted">
                    {data.remoteCount - data.jobs.length} more active remote listing{data.remoteCount - data.jobs.length === 1 ? '' : 's'} at {data.name}
                  </p>
                </div>
              )}
            </>
          ) : (
            <EmptyState
              icon={Building2}
              title="No active remote roles right now"
              description="This company may have filled its remote roles or paused hiring. Follow the company to get an alert when a new remote job appears."
              action={<Link href="/nomad" className="btn btn-primary btn-sm">Browse all remote jobs</Link>}
            />
          )}
          <p className="mt-4 text-[11px] leading-relaxed text-muted">
            Remote labels and pay figures come only from the listing location, text, and stated pay. Always open the original listing before you apply.
          </p>
        </div>

        <aside className="space-y-5">
          <div className="card p-5">
            <h3 className="font-display text-sm font-bold text-ink">Remote eligibility mix</h3>
            <ul className="mt-3 space-y-2 text-xs">
              {scopeOrder.map((scope) => (
                <li key={scope} className="flex items-center justify-between gap-2">
                  <Link href={`${filterHref}&scope=${scope}`} className="truncate text-muted hover:text-brand hover:underline">{REMOTE_SCOPE_LABELS[scope]}</Link>
                  <span className="shrink-0 font-semibold text-ink">{data.scopeCounts[scope]}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-5">
            <h3 className="font-display text-sm font-bold text-ink">Where these jobs come from</h3>
            <ul className="mt-3 space-y-2 text-xs">
              {data.sources.map((source) => (
                <li key={source.source} className="flex items-center justify-between gap-2">
                  <span className="truncate text-muted">{source.name || source.source}</span>
                  <span className="shrink-0 font-semibold text-ink">{source.count}</span>
                </li>
              ))}
            </ul>
          </div>

          {data.topSkills.length > 0 && (
            <div className="card p-5">
              <h3 className="font-display text-sm font-bold text-ink">Top skills in these remote roles</h3>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {data.topSkills.map((item) => (
                  <span key={item.skill} className="rounded-md bg-soft px-2 py-0.5 text-[11px] font-medium text-muted">
                    {item.skill} <span className="opacity-70">· {item.count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="card p-5">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-ink"><Wallet size={14} className="text-brand" /> Follow this company</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Follow {data.name} to get an alert when JOBVANTA discovers a new remote job from this company. Alerts follow your notification settings.
            </p>
            <div className="mt-3">
              <FollowCompanyButton companyName={data.name} initialFollowed={followed} signedIn={signedIn} loginHref={loginHref} />
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-900/70 dark:bg-emerald-950/20">
            <h3 className="font-display text-sm font-bold text-ink">Remote-only promise</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              This company profile only uses active listings that their source marked remote. If a listing closes or disappears from its source, it leaves this page on the next sync.
            </p>
          </div>
        </aside>
      </div>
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
