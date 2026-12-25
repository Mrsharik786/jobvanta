import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { COUNTRY_OPTIONS } from '@/lib/jobs/search';
import { AppShell } from '@/components/AppShell';
import { SalaryInsights } from '@/components/SalaryInsights';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Pay Insights' };
export const dynamic = 'force-dynamic';

export default async function InsightsPage() {
  const user = await requireUser();
  if (user.role === 'EMPLOYER') redirect('/employer');
  if (user.role === 'ADMIN') redirect('/admin');
  const countries = COUNTRY_OPTIONS.map(({ value, label }) => ({ value, label }));

  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Career intelligence"
        title="Pay insights"
        description="See typical pay from real JOBVANTA listings. Every figure comes only from active listings that publish a pay range — nothing is estimated or filled in."
      />
      <SalaryInsights countries={countries} />
    </AppShell>
  );
}
