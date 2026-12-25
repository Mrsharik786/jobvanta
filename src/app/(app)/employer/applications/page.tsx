import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { EmployerNav } from '@/components/EmployerNav';
import { EmployerApplications } from '@/components/EmployerApplications';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Applicants' };
export const dynamic = 'force-dynamic';

export default async function EmployerApplicationsPage() {
  const user = await requireUser();
  if (user.role !== 'EMPLOYER') redirect('/employer');
  return (
    <AppShell user={user}>
      <PageHeader eyebrow="Employer workspace" title="Applicants" description="Review every candidate who applied to your JOBVANTA-hosted jobs. Open an applicant to see their profile, cover letter, and resume details, move them through stages, and send a message." />
      <EmployerNav />
      <Suspense fallback={<div className="grid gap-3">{[1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl border border-line bg-card" />)}</div>}>
        <EmployerApplications />
      </Suspense>
    </AppShell>
  );
}
