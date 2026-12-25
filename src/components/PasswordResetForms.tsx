'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Mail, ShieldAlert } from 'lucide-react';
import { Alert } from './ui';

function Shell({ icon: Icon, title, subtitle, children }: { icon: typeof Mail; title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="card p-6 sm:p-8">
      <div className="mb-6">
        <span className="mb-4 grid h-11 w-11 place-items-center rounded-2xl bg-brand-soft text-brand">
          <Icon size={20} />
        </span>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">{title}</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ message: string; devLink?: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const detail = Array.isArray(data?.details) && data.details[0]?.message ? data.details[0].message : '';
        setError(data?.error || detail || 'Could not send the reset email. Please try again.');
        return;
      }
      setResult({
        message: data?.message || 'If an account exists for that email, we sent instructions to reset your password.',
        devLink: typeof data?.devLink === 'string' ? data.devLink : undefined,
      });
    } catch {
      setError('Network error. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <Shell icon={Mail} title="Check your email" subtitle="Next steps for resetting your password.">
        <Alert tone="success">{result.message}</Alert>
        {result.devLink && (
          <Alert tone="info" className="mt-4">
            This server has no email provider configured, so the reset link is shown here for local testing.{' '}
            <Link href={result.devLink} className="font-semibold underline">
              Open reset link
            </Link>
          </Alert>
        )}
        <p className="mt-5 text-xs leading-relaxed text-muted">
          The link works once and expires in 1 hour. If it does not arrive, check your spam folder or send it again.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={() => setResult(null)} className="btn btn-secondary flex-1">
            Send again
          </button>
          <Link href="/login" className="btn btn-primary flex-1">
            Back to sign in
          </Link>
        </div>
      </Shell>
    );
  }

  return (
    <Shell icon={KeyRound} title="Forgot your password?" subtitle="Enter the email on your account and we will send a link to choose a new password.">
      {error && <Alert tone="error" className="mb-5">{error}</Alert>}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="forgot-email" className="label">Email address</label>
          <div className="relative">
            <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="email"
              className="input pl-10"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              maxLength={254}
            />
          </div>
        </div>
        <button type="submit" disabled={busy} className="btn btn-primary w-full py-3">
          {busy ? <Loader2 size={17} className="animate-spin" /> : null}
          {busy ? 'Sending…' : 'Send reset link'}
          {!busy && <ArrowRight size={16} />}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Remembered it?{' '}
        <Link href="/login" className="link">Sign in</Link>
      </p>
    </Shell>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError('Use at least 8 characters with at least one letter and one number.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const detail = Array.isArray(data?.details) && data.details[0]?.message ? data.details[0].message : '';
        setError(data?.error || detail || 'Could not reset your password. Please try again.');
        return;
      }
      setDone(true);
    } catch {
      setError('Network error. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <Shell icon={ShieldAlert} title="Reset link missing" subtitle="This page needs a valid password reset link.">
        <Alert tone="error">Open the full link from your reset email, or request a new one.</Alert>
        <Link href="/forgot-password" className="btn btn-primary mt-5 w-full">
          Request a new link
        </Link>
      </Shell>
    );
  }

  if (done) {
    return (
      <Shell icon={CheckCircle2} title="Password updated" subtitle="Your new password is saved. For your safety, other sessions were signed out.">
        <Alert tone="success">You can now sign in with your new password.</Alert>
        <Link href="/login?reset=1" className="btn btn-primary mt-5 w-full py-3">
          Sign in <ArrowRight size={16} />
        </Link>
      </Shell>
    );
  }

  return (
    <Shell icon={KeyRound} title="Choose a new password" subtitle="Pick a password you do not use on other sites. The reset link works once.">
      {error && <Alert tone="error" className="mb-5">{error}</Alert>}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="new-password" className="label">New password</label>
          <div className="relative">
            <input
              id="new-password"
              name="new-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              className="input pr-11"
              placeholder="At least 8 characters, with a number"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              maxLength={128}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-muted hover:bg-soft hover:text-ink"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <p className="hint">Use 8+ characters with at least one letter and one number.</p>
        </div>
        <div>
          <label htmlFor="confirm-password" className="label">Confirm new password</label>
          <input
            id="confirm-password"
            name="confirm-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            className="input"
            placeholder="Type the password again"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            minLength={8}
            maxLength={128}
          />
        </div>
        <button type="submit" disabled={busy} className="btn btn-primary w-full py-3">
          {busy ? <Loader2 size={17} className="animate-spin" /> : null}
          {busy ? 'Saving…' : 'Reset password'}
          {!busy && <ArrowRight size={16} />}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Link expired?{' '}
        <Link href="/forgot-password" className="link">Request a new one</Link>
      </p>
    </Shell>
  );
}

export function VerifyEmailClient({ token }: { token: string }) {
  const [state, setState] = useState<'working' | 'ok' | 'error'>(token ? 'working' : 'error');
  const [message, setMessage] = useState(token ? '' : 'This page needs a verification link from your email.');
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !token) return;
    started.current = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setMessage(data?.error || 'This verification link is invalid or has expired.');
          setState('error');
          return;
        }
        setState('ok');
      } catch {
        setMessage('Network error. Check your connection and try the link again.');
        setState('error');
      }
    })();
  }, [token]);

  if (state === 'working') {
    return (
      <Shell icon={Mail} title="Verifying your email" subtitle="This only takes a moment.">
        <p className="flex items-center gap-2 text-sm text-muted">
          <Loader2 size={16} className="animate-spin" /> Checking your verification link…
        </p>
      </Shell>
    );
  }

  if (state === 'ok') {
    return (
      <Shell icon={CheckCircle2} title="Email verified" subtitle="Your email address is confirmed. Job alerts and reminders can now reach you.">
        <Alert tone="success">Thanks for confirming your email address.</Alert>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Link href="/home" className="btn btn-primary flex-1">
            Go to JOBVANTA <ArrowRight size={16} />
          </Link>
          <Link href="/login" className="btn btn-secondary flex-1">
            Sign in
          </Link>
        </div>
      </Shell>
    );
  }

  return (
    <Shell icon={ShieldAlert} title="Link not valid" subtitle="Verification links work once and expire after 24 hours.">
      <Alert tone="error">{message}</Alert>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        Sign in and use “Resend verification email” to get a fresh link.
      </p>
      <Link href="/login" className="btn btn-primary mt-5 w-full">
        Go to sign in
      </Link>
    </Shell>
  );
}
