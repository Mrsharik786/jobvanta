'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bookmark } from 'lucide-react';
import { cn } from '@/lib/utils';

export function SaveButton({ jobId, initialSaved = false, compact = false, className }: { jobId: string; initialSaved?: boolean; compact?: boolean; className?: string }) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    const next = !saved;
    setSaved(next);
    try {
      const res = await fetch(`/api/jobs/${jobId}/save`, { method: next ? 'POST' : 'DELETE' });
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setSaved(!next);
        if (data?.error) window.alert(data.error);
        return;
      }
      router.refresh();
    } catch {
      setSaved(!next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={saved}
      aria-label={saved ? 'Remove from saved jobs' : 'Save job'}
      title={saved ? 'Saved — click to remove' : 'Save job'}
      className={cn(
        'grid cursor-pointer place-items-center rounded-xl border transition-all active:scale-95',
        compact ? 'h-9 w-9' : 'h-10 w-10',
        saved ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-card text-muted hover:border-brand/40 hover:text-ink',
        className,
      )}
      disabled={busy}
    >
      <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}
