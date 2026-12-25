import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { resumes } from '@/db/schema';
import { requireUser } from '@/lib/auth';
import { resumeToJson } from '@/lib/resume/serialize';
import { AppShell } from '@/components/AppShell';
import { ResumeManager } from '@/components/ResumeManager';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Resume' };
export const dynamic = 'force-dynamic';

export default async function ResumePage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const user = await requireUser();
  if (user.role === 'EMPLOYER') redirect('/employer');
  if (user.role === 'ADMIN') redirect('/admin');
  const sp = await searchParams;
  const db = await getDb();
  const rows = await db.select().from(resumes).where(eq(resumes.userId, user.id)).orderBy(desc(resumes.createdAt));
  const initialResumes = JSON.parse(JSON.stringify(rows.map(resumeToJson)));

  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Your profile foundation"
        title="Resume"
        description="Upload a resume once and JOBVANTA turns it into a structured, editable profile. Your primary resume powers match scores; keep several versions for different roles."
      />
      <ResumeManager initialResumes={initialResumes} welcome={sp.welcome === '1'} />
    </AppShell>
  );
}
