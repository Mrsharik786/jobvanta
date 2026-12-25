import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { SettingsClient } from '@/components/SettingsClient';

export const metadata: Metadata = { title: 'Settings' };
export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const user = await requireUser();
  return (
    <AppShell user={user}>
      <SettingsClient user={user} />
    </AppShell>
  );
}
