import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { listFollowedCompaniesWithJobs } from '@/lib/company-follows';
import { AppShell } from '@/components/AppShell';
import { FollowedCompaniesList } from '@/components/FollowedCompaniesList';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Companies you follow · Nomad Center',
  description: 'Remote-hiring companies you follow on JOBVANTA, with active remote job counts and alerts for new remote roles.',
  alternates: { canonical: '/nomad/following' },
};
export const dynamic = 'force-dynamic';

export default async function NomadFollowingPage() {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent('/nomad/following')}`);
  if (user.role === 'EMPLOYER') redirect('/employer');
  if (user.role === 'ADMIN') redirect('/admin');
  const companies = await listFollowedCompaniesWithJobs(user.id);

  return (
    <AppShell user={user}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/nomad" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-ink">
          <ArrowLeft size={15} /> Back to Nomad Center
        </Link>
        <Link href="/nomad/weekly" className="text-xs font-bold text-brand hover:underline">
          New remote jobs this week →
        </Link>
      </div>
      <PageHeader
        eyebrow="Remote alerts"
        title="Companies you follow"
        description="Get an alert when JOBVANTA discovers a new remote job from a company you follow. Alerts follow your notification settings. Open any company page to follow more companies."
      />
      <FollowedCompaniesList companies={JSON.parse(JSON.stringify(companies))} signedIn />
    </AppShell>
  );
}
