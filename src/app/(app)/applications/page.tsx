import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { ApplicationsBoard } from '@/components/ApplicationsBoard';
import { TrackerInsights } from '@/components/TrackerInsights';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Applications' };
export const dynamic = 'force-dynamic';

export default async function ApplicationsPage() {
  const user = await requireUser();
  if (user.role === 'EMPLOYER') redirect('/employer');
  if (user.role === 'ADMIN') redirect('/admin');
  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Application tracker"
        title="Applications"
        description="Every job you save or apply to, organized from first look to offer. Open a card to update its status, log interviews, set follow-up reminders, and keep recruiter details together."
      />
      <div className="mb-5">
        <TrackerInsights />
      </div>
      <Suspense fallback={<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[1, 2, 3, 4].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl border border-line bg-card" />)}</div>}>
        <ApplicationsBoard />
      </Suspense>
    </AppShell>
  );
}
