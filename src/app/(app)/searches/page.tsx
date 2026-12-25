import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { SavedSearches } from '@/components/SavedSearches';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Saved Searches' };
export const dynamic = 'force-dynamic';

export default async function SavedSearchesPage() {
  const user = await requireUser();
  if (user.role === 'EMPLOYER') redirect('/employer');
  if (user.role === 'ADMIN') redirect('/admin');
  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Saved searches"
        title="Saved Searches"
        description="Save any job search and get a notification when new listings match it. Alerts follow your notification settings and only fire for jobs found after you save the search."
      />
      <SavedSearches />
    </AppShell>
  );
}
