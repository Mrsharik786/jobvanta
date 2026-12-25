import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { ResumeBuilder } from '@/components/ResumeBuilder';

export const metadata: Metadata = { title: 'Resume builder' };
export const dynamic = 'force-dynamic';

export default async function ResumeBuilderPage() {
  const user = await requireUser();
  if (user.role === 'EMPLOYER') redirect('/employer');
  if (user.role === 'ADMIN') redirect('/admin');
  return (
    <AppShell user={user}>
      <ResumeBuilder user={{ name: user.name, email: user.email, phone: user.phone, location: user.location || user.profile.location, desiredTitle: user.profile.desiredTitle, summary: user.profile.summary, skills: user.profile.skills, experience: user.profile.experience, education: user.profile.education, certifications: user.profile.certifications, languages: user.profile.languages }} />
    </AppShell>
  );
}
