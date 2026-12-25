'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, EmptyState } from './ui';
import { Building2, Check, Loader2, ShieldCheck, UserMinus, UserPlus, Users } from 'lucide-react';
import { cn, formatDate, initials } from '@/lib/utils';

interface TeamMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: 'OWNER' | 'RECRUITER';
  createdAt: string;
}

interface TeamResponse {
  members: TeamMember[];
  callerRole: 'OWNER' | 'RECRUITER';
  callerUserId: string;
  ownerUserId: string;
  companyName: string;
  currentCompanyId: string;
  companies: Array<{ id: string; name: string; role: 'OWNER' | 'RECRUITER' }>;
}

const RECRUITER_ABILITIES = [
  'Post and edit job listings for the company',
  'Review applicants and move them through pipeline stages',
  'Shortlist candidates and write private scorecards',
  'Message candidates through JOBVANTA',
  'Search candidates who opted in to employer discovery',
];

function RoleBadge({ role }: { role: 'OWNER' | 'RECRUITER' }) {
  return (
    <span
      className={cn(
        'badge',
        role === 'OWNER'
          ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
          : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
      )}
    >
      {role === 'OWNER' ? <ShieldCheck size={12} /> : <Users size={12} />}
      {role === 'OWNER' ? 'Owner' : 'Recruiter'}
    </span>
  );
}

export function EmployerTeam() {
  const [data, setData] = useState<TeamResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [switching, setSwitching] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/employer/team', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not load your team.');
      setData(json as TeamResponse);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your team.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    setActionError('');
    setActionMsg('');
    const trimmed = email.trim();
    if (!trimmed) {
      setActionError('Enter the email address of an employer account.');
      return;
    }
    setAdding(true);
    try {
      const res = await fetch('/api/employer/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not add that teammate.');
      setActionMsg(`${json?.member?.name || trimmed} was added as a recruiter. They received a JOBVANTA notification.`);
      setEmail('');
      await load(true);
    } catch (e2) {
      setActionError(e2 instanceof Error ? e2.message : 'Could not add that teammate.');
    } finally {
      setAdding(false);
    }
  }

  async function removeMember(id: string) {
    setActionError('');
    setActionMsg('');
    setRemoving(id);
    try {
      const res = await fetch(`/api/employer/team/${id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not remove that teammate.');
      setRemoveId(null);
      setActionMsg('The recruiter was removed from your team. They no longer have access to this workspace.');
      await load(true);
    } catch (e2) {
      setActionError(e2 instanceof Error ? e2.message : 'Could not remove that teammate.');
    } finally {
      setRemoving(null);
    }
  }

  async function switchCompany(companyId: string) {
    setActionError('');
    setActionMsg('');
    setSwitching(companyId);
    try {
      const res = await fetch('/api/employer/switch-company', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not switch company workspace.');
      window.location.assign('/employer');
    } catch (e2) {
      setActionError(e2 instanceof Error ? e2.message : 'Could not switch company workspace.');
      setSwitching(null);
    }
  }

  if (loading) {
    return (
      <div className="grid gap-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-2xl border border-line bg-card" />
        ))}
      </div>
    );
  }

  if (!data) {
    return <Alert tone="error">{error || 'Could not load your team.'}</Alert>;
  }

  const isOwner = data.callerRole === 'OWNER';
  const recruiters = data.members.filter((m) => m.role === 'RECRUITER');

  return (
    <div className="space-y-6">
      {actionError && <Alert tone="error">{actionError}</Alert>}
      {actionMsg && <Alert tone="success">{actionMsg}</Alert>}

      {data.companies.length > 1 && (
        <section className="card p-5">
          <div className="mb-3 flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
              <Building2 size={18} />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-ink">Your company workspaces</h2>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Your account can open more than one company workspace. Switching opens that company&apos;s jobs, applicants, and candidates.
              </p>
            </div>
          </div>
          <ul className="grid gap-2">
            {data.companies.map((c) => {
              const current = c.id === data.currentCompanyId;
              return (
                <li key={c.id} className={cn('flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5', current ? 'border-brand/40 bg-brand-soft/50' : 'border-line bg-soft/30')}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-card font-display text-[11px] font-bold text-brand">{initials(c.name)}</span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{c.name}</p>
                      <p className="text-[11px] text-muted">{c.role === 'OWNER' ? 'You own this workspace' : 'You are a recruiter on this team'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <RoleBadge role={c.role} />
                    {current ? (
                      <span className="badge bg-brand text-white">Current</span>
                    ) : (
                      <button type="button" onClick={() => switchCompany(c.id)} disabled={switching !== null} className="btn btn-secondary btn-sm">
                        {switching === c.id ? <Loader2 size={13} className="animate-spin" /> : null}
                        Open workspace
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-ink">
                {data.companyName} team <span className="text-sm font-semibold text-muted">({data.members.length})</span>
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {data.members.length === 1
                  ? 'Just you so far. Add recruiters to share the hiring work.'
                  : `${recruiters.length} recruiter${recruiters.length === 1 ? '' : 's'} working with you.`}
              </p>
            </div>
            <RoleBadge role={data.callerRole} />
          </div>

          <ul className="space-y-2.5">
            {data.members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-soft/30 p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft font-display text-xs font-bold text-brand">{initials(m.name)}</span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-ink">
                      <span className="truncate">{m.name}</span>
                      {m.userId === data.callerUserId && <span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand">You</span>}
                    </p>
                    <p className="truncate text-xs text-muted">{m.email}</p>
                    <p className="text-[11px] text-muted">Since {formatDate(m.createdAt)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <RoleBadge role={m.role} />
                  {isOwner && m.role !== 'OWNER' && (
                    removeId === m.id ? (
                      <span className="flex items-center gap-1.5">
                        <button type="button" onClick={() => removeMember(m.id)} disabled={removing === m.id} className="btn btn-danger btn-sm">
                          {removing === m.id ? <Loader2 size={13} className="animate-spin" /> : <UserMinus size={13} />}
                          Confirm remove
                        </button>
                        <button type="button" onClick={() => setRemoveId(null)} disabled={removing === m.id} className="btn btn-ghost btn-sm">
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button type="button" onClick={() => setRemoveId(m.id)} className="btn btn-ghost btn-sm text-muted hover:text-rose-600" aria-label={`Remove ${m.name} from the team`}>
                        <UserMinus size={14} /> Remove
                      </button>
                    )
                  )}
                </div>
              </li>
            ))}
          </ul>

          {recruiters.length === 0 && (
            <div className="mt-4">
              <EmptyState
                icon={Users}
                title="No recruiters yet"
                description="Add an existing employer account as a recruiter. They will share this company's jobs, applicants, scorecards, and candidate messages."
              />
            </div>
          )}

          {isOwner ? (
            <form onSubmit={addMember} className="mt-5 rounded-xl border border-line bg-soft/30 p-4">
              <label htmlFor="team-email" className="label text-sm">
                Add a recruiter by email
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="team-email"
                  type="email"
                  className="input py-2 text-sm"
                  placeholder="teammate@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={254}
                  required
                  autoComplete="off"
                />
                <button type="submit" disabled={adding} className="btn btn-primary btn-sm shrink-0 sm:px-4">
                  {adding ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}
                  Add recruiter
                </button>
              </div>
              <p className="hint">
                They need an existing employer account. They get a notification and can open this workspace from the Team page. Only the owner can add or remove team members.
              </p>
            </form>
          ) : (
            <Alert tone="info" className="mt-5">
              You are a recruiter on this team. Only the company owner ({data.members.find((m) => m.role === 'OWNER')?.name || 'the owner'}) can add or remove team members.
            </Alert>
          )}
        </section>

        <aside className="space-y-4">
          <section className="card p-5">
            <h2 className="font-display text-base font-bold text-ink">What recruiters can do</h2>
            <ul className="mt-3 space-y-2.5">
              {RECRUITER_ABILITIES.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs leading-relaxed text-ink/85">
                  <Check size={14} className="mt-0.5 shrink-0 text-emerald-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
              Owner only: adding or removing team members and changing the company profile. Team scorecards are visible to everyone who works in this company workspace.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
