import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { jobs } from '@/db/schema';
import { requireUser } from '@/lib/auth';
import { getCompanyForUser } from '@/lib/employer';
import { employerJobToJson } from '@/lib/employer-jobs';
import { AppShell } from '@/components/AppShell';
import { EmployerNav } from '@/components/EmployerNav';
import { JobForm } from '@/components/JobForm';

export const metadata: Metadata = { title: 'Edit job listing' };
export const dynamic = 'force-dynamic';

export default async function EditEmployerJobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (user.role !== 'EMPLOYER') redirect('/employer');
  const company = await getCompanyForUser(user.id);
  if (!company) notFound();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await getDb();
  const rows = await db.select().from(jobs).where(and(eq(jobs.id, id), eq(jobs.employerId, company.id))).limit(1);
  if (!rows[0]) notFound();
  if (rows[0].status === 'REMOVED') redirect('/employer/jobs');
  const job = JSON.parse(JSON.stringify(employerJobToJson(rows[0])));
  return (
    <AppShell user={user}>
      <EmployerNav />
      <JobForm initialJob={job} />
    </AppShell>
  );
}
