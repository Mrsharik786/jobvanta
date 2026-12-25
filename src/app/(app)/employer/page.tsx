import type { Metadata } from 'next';
import Link from 'next/link';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import {
  ArrowRight, BadgeCheck, BriefcaseBusiness, ClipboardList, Clock, Eye, Plus, ShieldCheck, Sparkles, UserCheck, Users,
} from 'lucide-react';
import { getDb } from '@/db';
import { applications, jobs } from '@/db/schema';
import { requireUser } from '@/lib/auth';
import { getCompanyForUser } from '@/lib/employer';
import { normalizeProfile } from '@/lib/schemas';
import { AppShell } from '@/components/AppShell';
import { EmployerGate, EmployerNav } from '@/components/EmployerNav';
import { Alert, CompanyAvatar, EmptyState, MatchRing, PageHeader, Stat } from '@/components/ui';
import { EMPLOYMENT_TYPE_LABELS, WORKPLACE_LABELS, formatDate, timeAgo } from '@/lib/utils';

export const metadata: Metadata = { title: 'Employer Dashboard' };
export const dynamic = 'force-dynamic';

export default async function EmployerPage() {
  const user = await requireUser();
  if (user.role !== 'EMPLOYER') {
    return (
      <AppShell user={user}>
        <PageHeader eyebrow="For employers" title="Employer Dashboard" description="Post jobs, review applicants, and find candidates who opted in." />
        <EmployerGate role={user.role} />
      </AppShell>
    );
  }
  const company = await getCompanyForUser(user.id);
  if (!company) {
    return (
      <AppShell user={user}>
        <PageHeader eyebrow="For employers" title="Employer Dashboard" />
        <Alert tone="warning">Your employer account does not have a company profile yet. Please register again or contact support.</Alert>
      </AppShell>
    );
  }
  const db = await getDb();
  const [jobRows, appRows, counts] = await Promise.all([
    db.select().from(jobs).where(eq(jobs.employerId, company.id)).orderBy(desc(jobs.createdAt)).limit(5),
    db
      .select({ app: applications, jobTitle: jobs.title, jobId: jobs.id, candidateName: sql<string>`(select name from users where users.id = ${applications.userId})` })
      .from(applications)
      .innerJoin(jobs, eq(jobs.id, applications.jobId))
      .where(and(eq(jobs.employerId, company.id), ne(applications.status, 'SAVED'), ne(applications.status, 'PLANNING')))
      .orderBy(desc(applications.createdAt))
      .limit(6),
    Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(jobs).where(and(eq(jobs.employerId, company.id), eq(jobs.status, 'ACTIVE'))),
      db.select({ count: sql<number>`count(*)::int` }).from(jobs).where(eq(jobs.employerId, company.id)),
      db.select({ count: sql<number>`count(*)::int` }).from(applications).innerJoin(jobs, eq(jobs.id, applications.jobId)).where(and(eq(jobs.employerId, company.id), eq(applications.status, 'APPLIED'))),
      db.select({ count: sql<number>`count(*)::int` }).from(applications).innerJoin(jobs, eq(jobs.id, applications.jobId)).where(and(eq(jobs.employerId, company.id), sql`${applications.status} in ('INTERVIEW_SCHEDULED','INTERVIEW_COMPLETED','OFFER')`)),
      db.select({ count: sql<number>`count(*)::int` }).from(applications).innerJoin(jobs, eq(jobs.id, applications.jobId)).where(and(eq(jobs.employerId, company.id), eq(applications.status, 'HIRED'))),
    ]),
  ]);
  const [activeJobs, totalJobs, newApplicants, inProgress, hires] = counts.map((c) => c[0]?.count ?? 0);
  const companyApps = { name: company.name, logoUrl: company.logoKey ? `/api/companies/${company.slug}/logo?t=${company.updatedAt.getTime()}` : null };
  const verified = company.verificationStatus === 'VERIFIED';

  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Employer workspace"
        title={`Welcome back, ${user.name.split(' ')[0]}`}
        description={`Manage hiring for ${company.name}: post roles, review applicants, and reach candidates who opted in.`}
        actions={<Link href="/employer/jobs/new" className="btn btn-primary"><Plus size={16} /> Post a job</Link>}
      />
      <EmployerNav />

      {/* Company strip */}
      <div className="card mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <CompanyAvatar name={company.name} logoUrl={companyApps.logoUrl} size="lg" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">{company.name}</h2>
              {verified ? <span className="badge bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"><BadgeCheck size={12} /> Verified</span> : <span className="badge bg-soft text-muted"><ShieldCheck size={12} /> {company.verificationStatus === 'PENDING' ? 'Verification pending' : 'Not verified'}</span>}
            </div>
            <p className="mt-0.5 text-sm text-muted">{company.industry || 'Industry not set'} · {company.location || 'Location not set'}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/employer/company" className="btn btn-secondary btn-sm">Edit company profile</Link>
          {!verified && company.verificationStatus !== 'PENDING' && <Link href="/employer/company#verification" className="btn btn-soft btn-sm">Request verification</Link>}
        </div>
      </div>

      {totalJobs === 0 && (
        <div className="mb-6 rounded-2xl border border-brand-200 bg-brand-soft p-5 dark:border-brand-900">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white"><Sparkles size={18} /></span>
              <div>
                <p className="font-display text-sm font-bold text-ink">Post your first job on JOBVANTA</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">Your listing appears in job search immediately. Candidates can apply with their resume and profile in a few clicks.</p>
              </div>
            </div>
            <Link href="/employer/jobs/new" className="btn btn-primary btn-sm shrink-0"><Plus size={14} /> Create a listing</Link>
          </div>
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <Stat label="Active jobs" value={activeJobs} hint={`${totalJobs} total`} icon={BriefcaseBusiness} />
        <Stat label="New applicants" value={newApplicants} hint="Waiting for review" icon={Users} />
        <Stat label="In progress" value={inProgress} hint="Interviews & offers" icon={ClipboardList} />
        <Stat label="Hires" value={hires} hint="Marked hired" icon={UserCheck} />
        <Stat label="Jobs posted" value={totalJobs} hint="All time" icon={Eye} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title">Recent applicants</h2>
            <Link href="/employer/applications" className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">View pipeline <ArrowRight size={13} /></Link>
          </div>
          {appRows.length === 0 ? (
            <EmptyState icon={Users} title="No applicants yet" description={totalJobs === 0 ? 'Post a job to start receiving applications from JOBVANTA candidates.' : 'Once candidates apply to your listings, they will appear here with their resume profile and cover letter.'} action={totalJobs === 0 ? <Link href="/employer/jobs/new" className="btn btn-primary btn-sm"><Plus size={14} /> Post a job</Link> : undefined} />
          ) : (
            <div className="card divide-y divide-line overflow-hidden">
              {appRows.map((row) => (
                <Link key={row.app.id} href={`/employer/applications?open=${row.app.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-soft">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand">{row.candidateName?.slice(0, 1).toUpperCase() ?? 'C'}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{row.candidateName ?? 'Candidate'} <span className="font-normal text-muted">applied to</span> {row.jobTitle}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{row.app.appliedAt ? `Applied ${timeAgo(row.app.appliedAt)}` : `Updated ${timeAgo(row.app.updatedAt)}`}</p>
                  </div>
                  <span className="badge shrink-0 bg-brand-soft text-brand">{row.app.status.replaceAll('_', ' ').toLowerCase()}</span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title">Your job listings</h2>
            <Link href="/employer/jobs" className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">Manage <ArrowRight size={13} /></Link>
          </div>
          {jobRows.length === 0 ? (
            <div className="card px-5 py-8 text-center">
              <BriefcaseBusiness size={22} className="mx-auto mb-2 text-muted" />
              <p className="text-sm font-semibold text-ink">No listings yet</p>
              <p className="mt-1 text-xs text-muted">Your posted jobs will show here with views and applicants.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {jobRows.map((job) => (
                <div key={job.id} className="card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/employer/jobs/${job.id}/edit`} className="block truncate text-sm font-bold text-ink hover:text-brand">{job.title}</Link>
                      <p className="mt-0.5 truncate text-xs text-muted">{job.location} · {WORKPLACE_LABELS[job.workplaceType] ?? job.workplaceType} · {EMPLOYMENT_TYPE_LABELS[job.employmentType] ?? job.employmentType}</p>
                    </div>
                    <span className={`badge shrink-0 ${job.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-soft text-muted'}`}>{job.status === 'ACTIVE' ? 'Active' : job.status === 'REMOVED' ? 'Removed' : job.status}</span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-muted">
                    <span>Posted {formatDate(job.createdAt, { month: 'short', day: 'numeric' })}</span>
                    <div className="flex items-center gap-2">
                      {job.status === 'ACTIVE' && <Link href={`/jobs/${job.id}`} className="font-bold text-brand hover:underline">View live</Link>}
                      <Link href={`/employer/jobs/${job.id}/edit`} className="font-bold text-brand hover:underline">Edit</Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <Link href="/employer/candidates" className="card group flex items-center gap-3 p-4 transition-all hover:-translate-y-0.5 hover:border-brand/30">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand"><Users size={18} /></span>
          <span><span className="block text-sm font-bold text-ink group-hover:text-brand">Search candidates</span><span className="block text-xs text-muted">Only opted-in profiles are shown.</span></span>
        </Link>
        <Link href="/employer/jobs/new" className="card group flex items-center gap-3 p-4 transition-all hover:-translate-y-0.5 hover:border-brand/30">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300"><Plus size={18} /></span>
          <span><span className="block text-sm font-bold text-ink group-hover:text-brand">Post a new job</span><span className="block text-xs text-muted">Goes live in search immediately.</span></span>
        </Link>
        <Link href="/employer/company" className="card group flex items-center gap-3 p-4 transition-all hover:-translate-y-0.5 hover:border-brand/30">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300"><ShieldCheck size={18} /></span>
          <span><span className="block text-sm font-bold text-ink group-hover:text-brand">Build trust</span><span className="block text-xs text-muted">Complete your profile and request verification.</span></span>
        </Link>
      </div>
    </AppShell>
  );
}
