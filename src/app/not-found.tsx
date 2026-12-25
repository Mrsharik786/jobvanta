import Link from 'next/link';
import { Compass } from 'lucide-react';
import { Logo } from '@/components/Logo';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
      <Logo />
      <span className="mt-10 inline-grid h-16 w-16 place-items-center rounded-2xl bg-brand-soft text-brand"><Compass size={28} /></span>
      <p className="mt-6 font-display text-5xl font-extrabold tracking-tight text-ink">404</p>
      <h1 className="mt-2 font-display text-xl font-bold text-ink">This page could not be found</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">The page may have moved, or the job listing may no longer exist. Try browsing live jobs instead.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/jobs" className="btn btn-primary">Browse jobs</Link>
        <Link href="/" className="btn btn-secondary">Go home</Link>
      </div>
    </div>
  );
}
