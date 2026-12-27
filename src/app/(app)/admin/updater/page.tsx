import type { Metadata } from 'next';
import { requireRole } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { AdminUpdater } from '@/components/AdminUpdater';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Job Updater' };
export const dynamic = 'force-dynamic';

export default async function AdminUpdaterPage() {
  const user = await requireRole(['ADMIN']);
  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Administration"
        title="Job Updater"
        description="See the last updater run, the database lock, and the automatic schedule. Use Run now to fetch fresh listings at any time."
      />
      <AdminUpdater />
    </AppShell>
  );
}
