import Link from 'next/link';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-grid grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-brand-950 to-indigo-950 p-10 text-white lg:flex xl:p-14">
        <div className="pointer-events-none absolute -right-32 top-1/4 h-96 w-96 rounded-full bg-brand-500/30 blur-[100px]" aria-hidden />
        <div className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-emerald-400/15 blur-[90px]" aria-hidden />
        <div className="relative">
          <Logo href="/" className="[&_span:last-child]:text-white" />
        </div>
        <div className="relative max-w-lg">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold"><Sparkles size={13} /> Your job search, organized</span>
          <h2 className="mt-5 font-display text-4xl font-extrabold leading-[1.12] tracking-[-0.03em] xl:text-[2.75rem]">
            Real jobs. Honest matches. <span className="bg-gradient-to-r from-sky-300 to-emerald-300 bg-clip-text text-transparent">A clearer path to work.</span>
          </h2>
          <p className="mt-5 text-base leading-relaxed text-white/65">
            Upload your resume once. JOBVANTA finds roles from official sources, explains every match score, and helps you apply and follow up.
          </p>
          <ul className="mt-8 space-y-3.5">
            {[
              'Structured profile built from your resume',
              'Match scores with a visible breakdown — never a black box',
              'Cover letters, interview prep, and recruiter messages',
              'Application tracker with reminders and notes',
            ].map((t) => (
              <li key={t} className="flex items-start gap-3 text-sm text-white/80">
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-300" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/45">JOBVANTA never creates fake listings and never scrapes LinkedIn or Indeed.</p>
      </div>

      <div className="flex min-h-screen flex-col">
        <header className="flex items-center justify-between px-5 py-4 sm:px-8">
          <div className="lg:hidden"><Logo href="/" size="sm" /></div>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/" className="btn btn-ghost btn-sm">Back to home</Link>
            <ThemeToggle />
          </div>
        </header>
        <div className="flex flex-1 items-center justify-center px-5 pb-10 sm:px-8">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </div>
    </div>
  );
}
