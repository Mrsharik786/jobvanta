import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getCompanyForUser } from '@/lib/employer';
import { AppShell } from '@/components/AppShell';
import { EmployerNav } from '@/components/EmployerNav';
import { CompanyProfileForm } from '@/components/CompanyProfileForm';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Company Profile' };
export const dynamic = 'force-dynamic';

export default async function EmployerCompanyPage() {
  const user = await requireUser();
  if (user.role !== 'EMPLOYER') redirect('/employer');
  const company = await getCompanyForUser(user.id);
  if (!company) notFound();
  const initialCompany = {
    id: company.id, name: company.name, slug: company.slug, website: company.website, industry: company.industry, size: company.size,
    description: company.description, location: company.location, verificationStatus: company.verificationStatus, verificationNote: company.verificationNote,
    logoUrl: company.logoKey ? `/api/companies/${company.slug}/logo?t=${company.updatedAt.getTime()}` : null,
  };
  return (
    <AppShell user={user}>
      <PageHeader eyebrow="Employer workspace" title="Company Profile" description="Your public employer brand on JOBVANTA. Details here appear on every job you post." />
      <EmployerNav />
      <CompanyProfileForm initialCompany={initialCompany} />
    </AppShell>
  );
}
