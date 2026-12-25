'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BriefcaseBusiness, Building2, LayoutDashboard, Plus, Search, UserRound, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

const TABS = [
  { href: '/employer', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/employer/jobs', label: 'Job Listings', icon: BriefcaseBusiness },
  { href: '/employer/applications', label: 'Applicants', icon: Users },
  { href: '/employer/candidates', label: 'Candidate Search', icon: Search },
  { href: '/employer/team', label: 'Team', icon: UserRound },
  { href: '/employer/company', label: 'Company Profile', icon: Building2 },
];

export function EmployerNav() {
  const pathname = usePathname();
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <nav className="no-scrollbar flex max-w-full gap-1.5 overflow-x-auto rounded-2xl border border-line bg-card p-1.5 shadow-soft" aria-label="Employer">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`);
          return (
            <Link key={t.href} href={t.href} className={cn('inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all sm:text-sm', active ? 'bg-brand text-white shadow-sm' : 'text-muted hover:bg-soft hover:text-ink')} aria-current={active ? 'page' : undefined}>
              <Icon size={15} /> {t.label}
            </Link>
          );
        })}
        <Link href="/employer/jobs/new" className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all sm:text-sm', pathname === '/employer/jobs/new' ? 'bg-brand text-white' : 'text-brand hover:bg-brand-soft')}>
          <Plus size={15} /> Post a Job
        </Link>
      </nav>
    </div>
  );
}

export function EmployerGate({ role }: { role: string }) {
  return (
    <div className="card mx-auto max-w-xl p-8 text-center">
      <span className="mx-auto mb-4 inline-grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand"><Building2 size={26} /></span>
      <h2 className="font-display text-xl font-extrabold tracking-tight text-ink">Employer dashboard</h2>
      {role === 'ADMIN' ? (
        <>
          <p className="mt-2 text-sm leading-relaxed text-muted">You are signed in as an administrator. Use the Admin Panel to manage employers, jobs, reports, and discovery. Employer tools require an employer account.</p>
          <Link href="/admin" className="btn btn-primary mt-5">Open Admin Panel</Link>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm leading-relaxed text-muted">This area is for employer accounts. Create a free employer account to post jobs, review applicants, and search candidates who have opted in to being discovered.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/register?role=employer" className="btn btn-primary">Create employer account</Link>
            <Link href="/home" className="btn btn-secondary">Back to job seeker home</Link>
          </div>
        </>
      )}
    </div>
  );
}
