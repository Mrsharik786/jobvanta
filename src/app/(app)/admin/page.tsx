import type { Metadata } from 'next';
import { requireRole } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { AdminDashboard } from '@/components/AdminDashboard';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Admin Panel' };
export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const user = await requireRole(['ADMIN']);
  return (
    <AppShell user={user}>
      <PageHeader eyebrow="Administration" title="Admin Panel" description="Monitor platform health, moderate listings and reports, manage users and employers, control discovery sources, and review AI usage and audit activity." />
      <AdminDashboard />
    </AppShell>
  );
}
