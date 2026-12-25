import Link from 'next/link';
import { ArrowRight, Globe } from 'lucide-react';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';

/** Header for the public Nomad Center pages (visitors who are not signed in). */
export function PublicNomadHeader({ loginHref = '/login?next=%2Fnomad' }: { loginHref?: string }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Logo />
        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Nomad Center">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300 lg:inline-flex">
            <Globe size={12} /> Remote work hub
          </span>
          <Link href="/nomad" className="btn btn-ghost btn-sm hidden sm:inline-flex">Remote jobs</Link>
          <Link href="/nomad/weekly" className="btn btn-ghost btn-sm hidden sm:inline-flex">New this week</Link>
          <ThemeToggle />
          <Link href={loginHref} className="btn btn-ghost btn-sm">Sign in</Link>
          <Link href="/register" className="btn btn-primary btn-sm">
            Get started <ArrowRight size={14} className="hidden sm:inline" />
          </Link>
        </nav>
      </div>
    </header>
  );
}
