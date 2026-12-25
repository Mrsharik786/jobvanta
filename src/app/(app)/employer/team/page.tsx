import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { EmployerNav } from '@/components/EmployerNav';
import { EmployerTeam } from '@/components/EmployerTeam';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Team' };
export const dynamic = 'force-dynamic';

export default async function EmployerTeamPage() {
  const user = await requireUser();
  if (user.role !== 'EMPLOYER') redirect('/employer');
  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Employer workspace"
        title="Team"
        description="Share your company workspace with recruiters. Everyone on the team works with the same job listings, applicants, and private scorecards."
      />
      <EmployerNav />
      <EmployerTeam />
    </AppShell>
  );
}
