'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Building2, Eye, EyeOff, Loader2, Mail, UserRound } from 'lucide-react';
import { Alert } from './ui';
import { cn } from '@/lib/utils';

export function AuthForm({ mode, initialRole = 'USER', nextPath }: { mode: 'login' | 'register'; initialRole?: 'USER' | 'EMPLOYER'; nextPath?: string }) {
  const router = useRouter();
  const isRegister = mode === 'register';
  const [role, setRole] = useState<'USER' | 'EMPLOYER'>(initialRole);
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [accept, setAccept] = useState(false);
  const [website, setWebsite] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (isRegister && !accept) {
      setError('Please accept the Terms and Privacy Notice to continue.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isRegister ? { name, email, password, role, companyName: role === 'EMPLOYER' ? companyName : '', acceptTerms: accept, website } : { email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const detail = Array.isArray(data?.details) && data.details[0]?.message ? data.details[0].message : '';
        setError(data?.error || detail || 'Something went wrong. Please try again.');
        setBusy(false);
        return;
      }
      const userRole = data?.user?.role ?? role;
      const target = userRole === 'ADMIN' ? '/admin' : userRole === 'EMPLOYER' ? '/employer' : nextPath && !isRegister && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : isRegister ? '/resume?welcome=1' : '/home';
      router.push(target);
      router.refresh();
    } catch {
      setError('Network error. Check your connection and try again.');
      setBusy(false);
    }
  }

  return (
    <div className="card p-6 sm:p-8">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">{isRegister ? 'Create your free account' : 'Welcome back'}</h1>
        <p className="mt-1.5 text-sm text-muted">{isRegister ? 'Start finding work that fits you in under two minutes.' : 'Sign in to continue your job search.'}</p>
      </div>

      {isRegister && (
        <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-soft p-1.5" role="tablist" aria-label="Account type">
          <button type="button" role="tab" aria-selected={role === 'USER'} onClick={() => setRole('USER')} className={cn('flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all', role === 'USER' ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink')}>
            <UserRound size={16} /> Job seeker
          </button>
          <button type="button" role="tab" aria-selected={role === 'EMPLOYER'} onClick={() => setRole('EMPLOYER')} className={cn('flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all', role === 'EMPLOYER' ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink')}>
            <Building2 size={16} /> Employer
          </button>
        </div>
      )}

      {error && <Alert tone="error" className="mb-5">{error}</Alert>}

      <form onSubmit={submit} className="space-y-4" noValidate>
        {isRegister && (
          <>
            <div>
              <label htmlFor="name" className="label">Full name</label>
              <input id="name" name="name" autoComplete="name" className="input" placeholder="Jordan Taylor" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={100} />
            </div>
            {role === 'EMPLOYER' && (
              <div>
                <label htmlFor="companyName" className="label">Company name</label>
                <input id="companyName" name="companyName" autoComplete="organization" className="input" placeholder="Acme Inc." value={companyName} onChange={(e) => setCompanyName(e.target.value)} required minLength={2} maxLength={120} />
              </div>
            )}
          </>
        )}
        <div>
          <label htmlFor="email" className="label">Email address</label>
          <div className="relative">
            <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input id="email" name="email" type="email" autoComplete="email" className="input pl-10" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} />
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="label">Password</label>
            {isRegister ? (
              <span className="mb-1.5 text-xs text-muted">At least 8 characters when registering</span>
            ) : (
              <Link href="/forgot-password" className="mb-1.5 text-xs font-semibold text-brand hover:underline">Forgot password?</Link>
            )}
          </div>
          <div className="relative">
            <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={isRegister ? 'new-password' : 'current-password'} className="input pr-11" placeholder={isRegister ? 'At least 8 characters, with a number' : 'Your password'} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={isRegister ? 8 : 1} maxLength={128} />
            <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-muted hover:bg-soft hover:text-ink" aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {isRegister && <p className="hint">Use 8+ characters with at least one letter and one number.</p>}
        </div>

        {isRegister && (
          <>
            <div className="sr-only" aria-hidden>
              <label htmlFor="website">Website</label>
              <input id="website" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>
            <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-muted">
              <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-0.5 h-4 w-4 cursor-pointer accent-[var(--brand)]" />
              <span>I agree to use JOBVANTA honestly and understand that match scores are estimates and external applications are completed on the employer&apos;s site.</span>
            </label>
          </>
        )}

        <button type="submit" disabled={busy} className="btn btn-primary w-full py-3">
          {busy ? <Loader2 size={17} className="animate-spin" /> : null}
          {busy ? (isRegister ? 'Creating account…' : 'Signing in…') : isRegister ? (role === 'EMPLOYER' ? 'Create employer account' : 'Create free account') : 'Sign in'}
          {!busy && <ArrowRight size={16} />}
        </button>
        {isRegister && (
          <p className="text-center text-xs leading-relaxed text-muted">
            We email you a link to verify your address. You can use JOBVANTA right away, and resend the link from the banner in the app.
          </p>
        )}
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        {isRegister ? 'Already have an account? ' : 'New to JOBVANTA? '}
        <Link href={isRegister ? '/login' : '/register'} className="link">{isRegister ? 'Sign in' : 'Create a free account'}</Link>
      </p>
    </div>
  );
}
