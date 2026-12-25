'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell, Bookmark, Bot, BriefcaseBusiness, Building2, CheckCheck, ClipboardList, Compass, FileText, Globe, GraduationCap, Home, Loader2, LogOut, MailCheck, Menu, Settings, ShieldCheck, Sparkles, TrendingUp, X,
} from 'lucide-react';
import type { PublicUser } from '@/lib/types';
import { cn, initials, timeAgo } from '@/lib/utils';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { InstallPrompt } from './InstallPrompt';

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
  badge?: string;
}

const NAV: NavItem[] = [
  { href: '/home', label: 'Home', icon: Home },
  { href: '/jobs', label: 'Discover Jobs', icon: Compass },
  { href: '/nomad', label: 'Nomad Center', icon: Globe },
  { href: '/searches', label: 'Saved Searches', icon: Bookmark },
  { href: '/matches', label: 'My Matches', icon: Sparkles },
  { href: '/skills', label: 'Skill Plan', icon: GraduationCap },
  { href: '/insights', label: 'Pay Insights', icon: TrendingUp },
  { href: '/applications', label: 'Applications', icon: ClipboardList },
  { href: '/resume', label: 'Resume', icon: FileText },
  { href: '/assistant', label: 'AI Career Assistant', icon: Bot, badge: 'AI' },
  { href: '/employer', label: 'Employer Dashboard', icon: Building2 },
  { href: '/settings', label: 'Settings', icon: Settings },
];

function VerifyEmailBanner() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [devLink, setDevLink] = useState('');
  const [verified, setVerified] = useState(false);

  async function resend() {
    setBusy(true);
    setMessage('');
    setDevLink('');
    try {
      const res = await fetch('/api/auth/resend-verification', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not send the verification email.');
      if (data?.alreadyVerified) {
        setVerified(true);
        setMessage('Your email is already verified. Refresh the page to update this notice.');
        return;
      }
      setMessage(
        data?.sent
          ? 'Verification email sent. Check your inbox.'
          : 'Email delivery is not set up on this server yet, so no email was sent.',
      );
      if (typeof data?.devLink === 'string') setDevLink(data.devLink);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not send the verification email.');
    } finally {
      setBusy(false);
    }
  }

  if (verified) return null;
  return (
    <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 text-xs leading-relaxed sm:text-sm">
          <MailCheck size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            <strong className="font-semibold">Verify your email address.</strong> We sent a confirmation link when you signed up. You can keep using JOBVANTA while your email is unverified.
          </span>
        </p>
        <button type="button" onClick={resend} disabled={busy} className="btn btn-secondary btn-sm shrink-0">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <MailCheck size={14} />}
          {message ? 'Send again' : 'Resend email'}
        </button>
      </div>
      {message && <p className="mt-2 text-xs leading-relaxed">{message}</p>}
      {devLink && (
        <p className="mt-1 text-xs leading-relaxed">
          Local test link (email is not configured here):{' '}
          <a href={devLink} className="font-semibold underline">open verification link</a>
        </p>
      )}
    </div>
  );
}

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: string;
  type: string;
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const boxRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setItems(data.notifications ?? []);
      setUnread(data.unread ?? 0);
    } catch {
      // Keep the previous count if the network is unavailable.
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [open, load]);

  async function markAll() {
    setItems((prev) => prev.map((i) => ({ ...i, read: true })));
    setUnread(0);
    await fetch('/api/notifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ all: true }) });
    router.refresh();
  }

  async function openItem(item: NotificationItem) {
    setOpen(false);
    if (!item.read) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, read: true } : i)));
      setUnread((n) => Math.max(0, n - 1));
      fetch('/api/notifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id }) }).catch(() => null);
    }
    if (item.link) router.push(item.link);
  }

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        className="relative grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-line bg-card text-muted transition-colors hover:bg-soft hover:text-ink"
      >
        <Bell size={17} />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
          <div className="absolute right-0 z-50 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-line bg-card shadow-pop">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <p className="font-display text-sm font-bold text-ink">Notifications</p>
                <p className="text-[11px] text-muted">{unread > 0 ? `${unread} unread` : 'You are all caught up'}</p>
              </div>
              <button type="button" onClick={markAll} disabled={unread === 0} className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand hover:bg-brand-soft disabled:cursor-default disabled:opacity-40">
                <CheckCheck size={13} /> Mark all read
              </button>
            </div>
            <div className="max-h-[420px] overflow-y-auto">
              {loading && items.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted">Loading…</p>}
              {!loading && items.length === 0 && (
                <div className="px-6 py-10 text-center">
                  <Bell size={22} className="mx-auto mb-2 text-muted" />
                  <p className="text-sm font-semibold text-ink">No notifications yet</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">New matches, application reminders, and employer messages will appear here.</p>
                </div>
              )}
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openItem(item)}
                  className={cn('block w-full cursor-pointer border-b border-line px-4 py-3 text-left transition-colors last:border-0 hover:bg-soft', !item.read && 'bg-brand-soft/40')}
                >
                  <div className="flex items-start gap-2.5">
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', item.read ? 'bg-transparent' : 'bg-brand')} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold leading-snug text-ink">{item.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted line-clamp-2">{item.body}</p>
                      <p className="mt-1 text-[11px] text-muted">{timeAgo(item.createdAt)}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function AppShell({ user, children }: { user: PublicUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const nav = user.role === 'ADMIN' ? [...NAV, { href: '/admin', label: 'Admin Panel', icon: ShieldCheck }] : NAV;

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isActive = (href: string) => (href === '/home' ? pathname === '/home' : pathname === href || pathname.startsWith(`${href}/`));

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Still navigate away; the cookie may already be gone.
    }
    router.push('/');
    router.refresh();
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pb-5 pt-5">
        <Logo href={user.role === 'EMPLOYER' ? '/employer' : user.role === 'ADMIN' ? '/admin' : '/home'} />
        <button type="button" onClick={() => setMobileOpen(false)} className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-muted hover:bg-soft lg:hidden" aria-label="Close menu">
          <X size={18} />
        </button>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3" aria-label="Main navigation">
        <p className="px-3 pb-1.5 pt-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Workspace</p>
        {nav.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className={cn('nav-item', isActive(item.href) && 'nav-item-active')} aria-current={isActive(item.href) ? 'page' : undefined}>
              <Icon size={18} strokeWidth={2} />
              <span className="flex-1">{item.label}</span>
              {item.badge && <span className="rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">{item.badge}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="m-3 rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 to-indigo-50 p-4 dark:border-brand-900/60 dark:from-brand-950/60 dark:to-indigo-950/40">
        <div className="mb-2 flex items-center gap-2 text-brand">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand text-white">
            <BriefcaseBusiness size={14} />
          </span>
          <p className="font-display text-xs font-bold text-ink">Keep your profile fresh</p>
        </div>
        <p className="text-[11px] leading-relaxed text-muted">Update your skills and preferences to keep your matches accurate.</p>
        <Link href="/resume" className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
          Update resume →
        </Link>
      </div>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-2.5 rounded-xl px-2 py-2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-indigo-600 text-xs font-bold text-white">{initials(user.name)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
            <p className="truncate text-[11px] capitalize text-muted">
              {user.role === 'USER' ? 'Job seeker' : user.role === 'EMPLOYER' ? 'Employer' : 'Administrator'} · {user.plan === 'PRO' ? 'Pro' : 'Free'}
            </p>
          </div>
          <button type="button" onClick={logout} disabled={loggingOut} className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50" aria-label="Sign out" title="Sign out">
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-brand focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-white">
        Skip to main content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[256px] border-r border-line bg-sidebar lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm" onClick={() => setMobileOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-[280px] max-w-[86vw] border-r border-line bg-sidebar shadow-pop">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-[256px]">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6 lg:hidden">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setMobileOpen(true)} className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-line bg-card text-ink" aria-label="Open menu">
              <Menu size={18} />
            </button>
            <Logo href={user.role === 'EMPLOYER' ? '/employer' : user.role === 'ADMIN' ? '/admin' : '/home'} size="sm" />
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <ThemeToggle />
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8 lg:py-8">
          <div className="mb-4 hidden justify-end gap-2 lg:flex">
            <NotificationBell />
            <ThemeToggle />
          </div>
          {user.emailVerified === false && <VerifyEmailBanner />}
          {children}
        </main>
      </div>
      <InstallPrompt />
    </div>
  );
}
