import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getCompanyForUser } from '@/lib/employer';
import { AppShell } from '@/components/AppShell';
import { EmployerNav } from '@/components/EmployerNav';
import { JobForm } from '@/components/JobForm';

export const metadata: Metadata = { title: 'Post a job' };
export const dynamic = 'force-dynamic';

export default async function NewEmployerJobPage() {
  const user = await requireUser();
  if (user.role !== 'EMPLOYER') redirect('/employer');
  const company = await getCompanyForUser(user.id);
  if (!company) redirect('/employer');
  return (
    <AppShell user={user}>
      <EmployerNav />
      <JobForm />
    </AppShell>
  );
}
