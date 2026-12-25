import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth';
import { COUNTRY_OPTIONS, getJobFacets, parseJobQuery, searchJobs } from '@/lib/jobs/search';
import { AppShell } from '@/components/AppShell';
import { JobsExplorer } from '@/components/JobsExplorer';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Discover Jobs' };
export const dynamic = 'force-dynamic';

export default async function JobsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (typeof v === 'string') usp.set(k, v);
  }
  if (!usp.get('sort') && (user.profile.skills.length > 0 || user.profile.summary.length > 0)) usp.set('sort', 'match');
  let params = parseJobQuery(usp);
  if (params.category === 'best' || params.category === 'skills' || params.category === 'may-qualify' || params.category === 'near' || params.category === 'no-experience' || params.category === 'entry' || params.category === 'internships' || params.category === 'apprenticeships' || params.category === 'high-paying') {
    // category feeds are understood by searchJobs
  }
  const [result, facets] = await Promise.all([searchJobs(params, user), getJobFacets()]);
  // Normalize to a plain serializable object for the client component.
  const initialParams = JSON.parse(JSON.stringify({ ...params, page: result.page, limit: params.limit ?? 12 }));
  const countries = COUNTRY_OPTIONS.map(({ value, label }) => ({ value, label }));

  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Job discovery"
        title="Discover Jobs"
        description={`Search ${facets.totalActive.toLocaleString()} live listings from official job sources. Filter by workplace, pay, experience, and more — then open any role for your full match breakdown.`}
      />
      <JobsExplorer initialParams={initialParams} initialResult={result} facets={facets} countries={countries} />
    </AppShell>
  );
}
