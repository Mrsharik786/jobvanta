import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { EmployerNav } from '@/components/EmployerNav';
import { CandidateSearch } from '@/components/CandidateSearch';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Candidate Search' };
export const dynamic = 'force-dynamic';

export default async function EmployerCandidatesPage() {
  const user = await requireUser();
  if (user.role !== 'EMPLOYER') redirect('/employer');
  return (
    <AppShell user={user}>
      <PageHeader eyebrow="Employer workspace" title="Candidate Search" description="Find job seekers who chose to be discoverable. Filter by keywords, skills, location, and experience, then start a conversation through JOBVANTA." />
      <EmployerNav />
      <CandidateSearch />
    </AppShell>
  );
}
