import type { ReactNode } from 'react';
import { Building2 } from 'lucide-react';
import { cn, initials } from '@/lib/utils';
import { matchTone } from '@/lib/jobs/match';

export function MatchRing({ score, size = 56, stroke = 5, showLabel = false, className }: { score: number; size?: number; stroke?: number; showLabel?: boolean; className?: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = (clamped / 100) * c;
  const tone = matchTone(clamped);
  return (
    <div className={cn('inline-flex items-center gap-2', className)} title={`${clamped}% match — estimate from your profile, not a guarantee`}>
      <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-soft" />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone.ring} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${dash} ${c}`} />
        </svg>
        <span className="absolute font-display text-sm font-extrabold tabular-nums text-ink" style={{ fontSize: Math.max(11, size * 0.27) }}>
          {clamped}%
        </span>
      </span>
      {showLabel && (
        <span className="leading-tight">
          <span className="block text-xs font-semibold text-ink">Match score</span>
          <span className="block text-[11px] text-muted">Estimate from your profile</span>
        </span>
      )}
    </div>
  );
}

export function ScoreBar({ label, value }: { label: string; value: number | null }) {
  if (value == null) {
    return (
      <div>
        <div className="mb-1 flex items-center justify-between text-xs">
          <span className="font-medium text-muted">{label}</span>
          <span className="text-muted">Not scored</span>
        </div>
        <div className="h-1.5 rounded-full bg-soft" />
      </div>
    );
  }
  const tone = value >= 80 ? 'bg-emerald-500' : value >= 60 ? 'bg-blue-500' : value >= 40 ? 'bg-amber-500' : 'bg-slate-400';
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium text-ink">{label}</span>
        <span className="font-semibold tabular-nums text-muted">{Math.round(value)}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-soft">
        <div className={cn('h-full rounded-full transition-all duration-500', tone)} style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

export function CompanyAvatar({ name, logoUrl, size = 'md', className }: { name: string; logoUrl?: string | null; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const dims = size === 'sm' ? 'h-8 w-8 rounded-lg text-[11px]' : size === 'lg' ? 'h-14 w-14 rounded-2xl text-lg' : 'h-11 w-11 rounded-xl text-sm';
  if (logoUrl) {
    return <img src={logoUrl} alt={`${name} logo`} className={cn('shrink-0 border border-line bg-white object-contain p-1', dims, className)} loading="lazy" />;
  }
  const palettes = ['from-blue-500 to-indigo-600', 'from-emerald-500 to-teal-600', 'from-violet-500 to-purple-600', 'from-amber-500 to-orange-600', 'from-rose-500 to-pink-600', 'from-sky-500 to-cyan-600'];
  const idx = Array.from(name).reduce((a, c) => a + c.charCodeAt(0), 0) % palettes.length;
  return (
    <span className={cn('grid shrink-0 place-items-center bg-gradient-to-br font-display font-bold text-white', palettes[idx], dims, className)} aria-hidden>
      {initials(name)}
    </span>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }: { icon?: typeof Building2; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center justify-center px-6 py-12 text-center">
      {Icon && (
        <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-brand">
          <Icon size={22} />
        </span>
      )}
      <h3 className="font-display text-base font-bold text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Alert({ tone = 'info', children, className }: { tone?: 'info' | 'error' | 'success' | 'warning'; children: ReactNode; className?: string }) {
  const tones: Record<string, string> = {
    info: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200',
    error: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200',
    warning: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200',
  };
  return <div className={cn('rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed', tones[tone], className)}>{children}</div>;
}

export function Stat({ label, value, hint, icon: Icon }: { label: string; value: string | number; hint?: string; icon?: typeof Building2 }) {
  return (
    <div className="stat-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
          <p className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-ink">{value}</p>
          {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
        </div>
        {Icon && (
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
            <Icon size={17} />
          </span>
        )}
      </div>
    </div>
  );
}
