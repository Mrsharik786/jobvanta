import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { isProfileMatchable } from '@/lib/jobs/match';
import { searchJobs } from '@/lib/jobs/search';
import { buildNomadSearchParams, getNomadOverview, nomadFiltersFromQuery } from '@/lib/nomad';
import { AppShell } from '@/components/AppShell';
import { NomadCenter } from '@/components/NomadCenter';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Nomad Center' };
export const dynamic = 'force-dynamic';

export default async function NomadPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  if (user.role === 'EMPLOYER') redirect('/employer');
  if (user.role === 'ADMIN') redirect('/admin');

  const sp = await searchParams;
  const usp = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    if (typeof value === 'string') usp.set(key, value);
  }
  const filters = nomadFiltersFromQuery(usp);
  const canMatch = isProfileMatchable(user.profile);
  const initialParams = buildNomadSearchParams(filters);
  const [initialResult, overview] = await Promise.all([searchJobs(initialParams, user), getNomadOverview()]);

  return (
    <AppShell user={user}>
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
      />
    </AppShell>
  );
}
