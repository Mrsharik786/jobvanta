import Link from 'next/link';
import { BriefcaseBusiness } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Logo({ href = '/', size = 'md', className }: { href?: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const box = size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-11 w-11 rounded-2xl' : 'h-9 w-9 rounded-xl';
  const icon = size === 'sm' ? 16 : size === 'lg' ? 22 : 18;
  const text = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';
  return (
    <Link href={href} className={cn('group inline-flex items-center gap-2.5', className)} aria-label="JOBVANTA home">
      <span className={cn('relative grid place-items-center bg-gradient-to-br from-brand-500 to-indigo-600 text-white shadow-[0_8px_20px_-6px_rgba(36,87,230,0.6)] transition-transform group-hover:-rotate-3', box)}>
        <BriefcaseBusiness size={icon} strokeWidth={2.4} />
        <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-card bg-emerald-400" />
      </span>
      <span className={cn('font-display font-extrabold tracking-[-0.04em] text-ink', text)}>
        JOB<span className="text-brand">VANTA</span>
      </span>
    </Link>
  );
}
