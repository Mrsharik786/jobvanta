'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, Check, Loader2 } from 'lucide-react';
import { companyKey } from '@/lib/company';
import { cn } from '@/lib/utils';

const FOLLOW_EVENT = 'jobvanta:company-follow';

/**
 * Follow or unfollow a remote-hiring company. New remote listings from a
 * followed company create an in-app alert (and email/push if chosen in
 * Settings). Visitors who are not signed in get a sign-in link instead.
 */
export function FollowCompanyButton({
  companyName,
  initialFollowed = false,
  signedIn,
  compact = false,
  loginHref = '/login?next=%2Fnomad',
  onChanged,
}: {
  companyName: string;
  initialFollowed?: boolean;
  signedIn: boolean;
  compact?: boolean;
  loginHref?: string;
  onChanged?: (followed: boolean) => void;
}) {
  const router = useRouter();
  const key = companyKey(companyName);
  const [followed, setFollowed] = useState(initialFollowed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setFollowed(initialFollowed);
  }, [initialFollowed]);

  // The same company can show more than one follow button on a page (for
  // example, the header and sidebar of a company profile). Keep them in sync.
  useEffect(() => {
    function onFollowChange(event: Event) {
      const detail = (event as CustomEvent<{ key: string; followed: boolean }>).detail;
      if (detail && detail.key === key) setFollowed(detail.followed);
    }
    window.addEventListener(FOLLOW_EVENT, onFollowChange);
    return () => window.removeEventListener(FOLLOW_EVENT, onFollowChange);
  }, [key]);

  const baseClass = compact
    ? 'inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-line bg-card transition-colors disabled:opacity-60'
    : 'btn btn-secondary btn-sm';

  if (!signedIn) {
    return (
      <Link
        href={loginHref}
        aria-label={`Sign in to follow ${companyName}`}
        title={`Sign in to follow ${companyName}`}
        className={cn(baseClass, 'text-muted hover:text-brand')}
      >
        <Bell size={13} />
        {!compact && 'Follow company'}
      </Link>
    );
  }

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/company-follows', {
        method: followed ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyName }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        router.push(loginHref);
        return;
      }
      if (!res.ok) throw new Error(data?.error || 'Could not update follow.');
      const next = !followed;
      setFollowed(next);
      window.dispatchEvent(new CustomEvent(FOLLOW_EVENT, { detail: { key, followed: next } }));
      onChanged?.(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update follow.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={followed}
        aria-label={followed ? `Unfollow ${companyName}` : `Follow ${companyName}`}
        title={
          error ||
          (followed
            ? `Following ${companyName}. You get an alert when a new remote job from this company arrives.`
            : `Follow ${companyName} to get an alert when a new remote job arrives`)
        }
        className={cn(baseClass, followed ? 'border-brand/40 bg-brand-soft text-brand' : 'text-muted hover:text-brand')}
      >
        {busy ? <Loader2 size={13} className="animate-spin" /> : followed ? <Check size={13} /> : <Bell size={13} />}
        {!compact && (followed ? 'Following' : 'Follow company')}
      </button>
      {error && !compact && <span className="text-[11px] text-rose-600 dark:text-rose-300">{error}</span>}
    </span>
  );
}
