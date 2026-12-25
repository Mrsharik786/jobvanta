import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { desc, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { applications, jobs } from '@/db/schema';
import { requireUser } from '@/lib/auth';
import { getCompanyForUser } from '@/lib/employer';
import { employerJobToJson } from '@/lib/employer-jobs';
import { AppShell } from '@/components/AppShell';
import { EmployerNav } from '@/components/EmployerNav';
import { EmployerJobsManager } from '@/components/EmployerJobsManager';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Job Listings' };
export const dynamic = 'force-dynamic';

export default async function EmployerJobsPage() {
  const user = await requireUser();
  if (user.role !== 'EMPLOYER') redirect('/employer');
  const company = await getCompanyForUser(user.id);
  if (!company) notFound();
  const db = await getDb();
  const rows = await db.select().from(jobs).where(eq(jobs.employerId, company.id)).orderBy(desc(jobs.createdAt));
  const counts = await db
    .select({ jobId: applications.jobId, count: sql<number>`count(*)::int` })
    .from(applications)
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .where(eq(jobs.employerId, company.id))
    .groupBy(applications.jobId);
  const map = new Map(counts.map((c) => [c.jobId, c.count]));
  const initialJobs = rows.map((r) => ({ ...employerJobToJson(r), applicationCount: map.get(r.id) ?? 0 }));

  return (
    <AppShell user={user}>
      <PageHeader eyebrow="Employer workspace" title="Job Listings" description="Create, edit, and manage your openings. Active listings are searchable by candidates immediately." />
      <EmployerNav />
      <EmployerJobsManager initialJobs={JSON.parse(JSON.stringify(initialJobs))} />
    </AppShell>
  );
}
