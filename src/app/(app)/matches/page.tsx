import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FileText, Sparkles, Target } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { isProfileMatchable } from '@/lib/jobs/match';
import { searchJobs } from '@/lib/jobs/search';
import { AppShell } from '@/components/AppShell';
import { JobCard } from '@/components/JobCard';
import { EmptyState, PageHeader } from '@/components/ui';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'My Matches' };
export const dynamic = 'force-dynamic';

const THRESHOLDS = [
  { value: '', label: 'All scored matches' },
  { value: '80', label: 'Strong (80%+)' },
  { value: '70', label: 'Good (70%+)' },
  { value: '55', label: 'Fair (55%+)' },
];

export default async function MatchesPage({ searchParams }: { searchParams: Promise<{ min?: string }> }) {
  const user = await requireUser();
  if (user.role === 'EMPLOYER') redirect('/employer');
  if (user.role === 'ADMIN') redirect('/admin');
  const sp = await searchParams;
  const min = ['80', '70', '55'].includes(sp.min ?? '') ? Number(sp.min) : 0;
  const canMatch = isProfileMatchable(user.profile);
  const result = canMatch ? await searchJobs({ sort: 'match', category: 'best', limit: 48, page: 1 }, user) : { jobs: [], total: 0, pages: 0, sort: 'match' as const, page: 1, profileUsed: false };
  const jobs = result.jobs.filter((j) => (j.match?.score ?? 0) >= min);
  const counts = {
    strong: result.jobs.filter((j) => (j.match?.score ?? 0) >= 80).length,
    good: result.jobs.filter((j) => (j.match?.score ?? 0) >= 70).length,
    fair: result.jobs.filter((j) => (j.match?.score ?? 0) >= 55).length,
  };

  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Personalized matching"
        title="My Matches"
        description="Roles ranked by how well they fit your profile. Open any job to see exactly why it matched, which skills you already have, and what to address before applying."
        actions={<Link href="/resume" className="btn btn-secondary btn-sm"><FileText size={14} /> Update profile</Link>}
      />

      {!canMatch ? (
        <EmptyState
          icon={Target}
          title="Add your resume to unlock matches"
          description="JOBVANTA needs a few details about your skills and experience before it can score jobs for you. Upload a resume or build one in about a minute."
          action={<div className="flex flex-wrap justify-center gap-2"><Link href="/resume" className="btn btn-primary">Upload or build a resume</Link><Link href="/jobs" className="btn btn-secondary">Browse jobs</Link></div>}
        />
      ) : (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            {[
              { label: 'Strong matches', value: counts.strong, hint: '80% and above', min: '80', tone: 'text-emerald-600' },
              { label: 'Good matches', value: counts.good, hint: '70% and above', min: '70', tone: 'text-brand' },
              { label: 'Fair matches', value: counts.fair, hint: '55% and above', min: '55', tone: 'text-amber-600' },
            ].map((s) => (
              <Link key={s.min} href={`/matches?min=${s.min}`} className={cn('stat-card transition-all hover:-translate-y-0.5 hover:border-brand/30', min === Number(s.min) && 'border-brand ring-2 ring-[var(--ring)]')}>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">{s.label}</p>
                <p className={cn('mt-1 font-display text-2xl font-extrabold', s.tone)}>{s.value}</p>
                <p className="mt-0.5 text-xs text-muted">{s.hint}</p>
              </Link>
            ))}
          </div>

          <div className="mb-5 flex flex-wrap items-center gap-2">
            {THRESHOLDS.map((t) => (
              <Link key={t.value} href={t.value ? `/matches?min=${t.value}` : '/matches'} className={cn('chip', (t.value === '' && min === 0) || (t.value !== '' && min === Number(t.value)) ? 'chip-active' : '')}>
                {t.label}
              </Link>
            ))}
            <span className="ml-auto text-xs text-muted">Showing {jobs.length} of top {result.jobs.length} scored roles</span>
          </div>

          {jobs.length > 0 ? (
            <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {jobs.map((job) => <JobCard key={job.id} job={job} />)}
            </div>
          ) : (
            <EmptyState
              icon={Sparkles}
              title="No roles at this match level yet"
              description="Try a lower threshold, update your skills, or broaden your preferences. New listings are discovered regularly."
              action={<Link href="/matches" className="btn btn-primary btn-sm">Show all scored matches</Link>}
            />
          )}

          <div className="mt-8 rounded-2xl border border-line bg-card p-5 text-xs leading-relaxed text-muted">
            <strong className="text-ink">About these scores:</strong> Match scores are estimates generated from the profile you provide, weighted across required skills, experience, education, certifications, location, salary, title, and stated preferences. Missing information lowers the score instead of being guessed. Employers make their own decisions, so use the breakdown as guidance — not a guarantee.
          </div>
        </>
      )}
    </AppShell>
  );
}
