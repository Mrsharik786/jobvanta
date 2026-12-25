'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, BellOff, Bookmark, ExternalLink, Loader2, Pencil, Trash2 } from 'lucide-react';
import type { SavedSearchDto } from '@/lib/saved-searches';
import { timeAgo } from '@/lib/utils';
import { Alert, EmptyState } from './ui';

export function SavedSearches() {
  const [searches, setSearches] = useState<SavedSearchDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/saved-searches', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not load saved searches.');
      setSearches(data.searches ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load saved searches.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleAlerts(s: SavedSearchDto) {
    setBusyId(s.id);
    setError('');
    setMsg('');
    try {
      const res = await fetch(`/api/saved-searches/${s.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alertsEnabled: !s.alertsEnabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not update alerts.');
      setSearches((prev) => prev.map((item) => (item.id === s.id ? data.search : item)));
      setMsg(`Alerts ${data.search.alertsEnabled ? 'turned on' : 'turned off'} for “${data.search.name}”.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update alerts.');
    } finally {
      setBusyId(null);
    }
  }

  function startRename(s: SavedSearchDto) {
    setEditingId(s.id);
    setEditName(s.name);
    setConfirmId(null);
    setError('');
    setMsg('');
  }

  async function saveRename(e: React.FormEvent, id: string) {
    e.preventDefault();
    const name = editName.trim();
    if (!name) {
      setError('Enter a name for this search.');
      return;
    }
    setBusyId(id);
    setError('');
    setMsg('');
    try {
      const res = await fetch(`/api/saved-searches/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not rename this search.');
      setSearches((prev) => prev.map((item) => (item.id === id ? data.search : item)));
      setEditingId(null);
      setMsg(`Renamed to “${data.search.name}”.`);
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : 'Could not rename this search.');
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id: string) {
    const target = searches.find((s) => s.id === id);
    setBusyId(id);
    setError('');
    setMsg('');
    try {
      const res = await fetch(`/api/saved-searches/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not delete this search.');
      setSearches((prev) => prev.filter((item) => item.id !== id));
      setConfirmId(null);
      setMsg(`Deleted${target ? ` “${target.name}”` : ' saved search'}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete this search.');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="grid gap-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl border border-line bg-card" />
        ))}
      </div>
    );
  }

  return (
    <div>
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}
      {msg && <div aria-live="polite"><Alert tone="success" className="mb-4">{msg}</Alert></div>}

      {searches.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No saved searches yet"
          description="Run a search on the Discover Jobs page, set your filters, and choose “Save this search”. JOBVANTA will notify you when new listings match it."
          action={<Link href="/jobs" className="btn btn-primary">Find jobs to save</Link>}
        />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">
              {searches.length} saved search{searches.length === 1 ? '' : 'es'} · Alerts follow your{' '}
              <Link href="/settings" className="link">notification settings</Link>.
            </p>
            <Link href="/jobs" className="btn btn-secondary btn-sm">Find jobs to save</Link>
          </div>

          <div className="space-y-3">
            {searches.map((s) => (
              <article key={s.id} className="card p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    {editingId === s.id ? (
                      <form onSubmit={(e) => saveRename(e, s.id)} className="flex flex-wrap items-center gap-2">
                        <label htmlFor={`rename-${s.id}`} className="sr-only">Search name</label>
                        <input
                          id={`rename-${s.id}`}
                          className="input max-w-xs py-1.5 text-sm"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          maxLength={80}
                          autoFocus
                        />
                        <button type="submit" className="btn btn-primary btn-sm" disabled={!editName.trim() || busyId === s.id}>
                          {busyId === s.id ? <Loader2 size={13} className="animate-spin" /> : null} Save
                        </button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingId(null)}>Cancel</button>
                      </form>
                    ) : (
                      <h2 className="font-display text-base font-bold text-ink">{s.name}</h2>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {s.chips.map((chip) => (
                        <span key={chip} className="rounded-md bg-soft px-2 py-0.5 text-[11px] font-medium text-ink">{chip}</span>
                      ))}
                    </div>
                    <p className="mt-2 text-[11px] text-muted">
                      Saved {timeAgo(s.createdAt)} · {s.lastNotifiedAt ? `Last alert ${timeAgo(s.lastNotifiedAt)}` : 'No alerts sent yet'}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Link href={s.href} className="btn btn-soft btn-sm">
                      <ExternalLink size={13} /> View matches
                    </Link>
                    <button
                      type="button"
                      onClick={() => toggleAlerts(s)}
                      disabled={busyId === s.id}
                      aria-pressed={s.alertsEnabled}
                      title={s.alertsEnabled ? 'Turn alerts off for this search' : 'Turn alerts on for this search'}
                      className="btn btn-secondary btn-sm"
                    >
                      {busyId === s.id ? <Loader2 size={13} className="animate-spin" /> : s.alertsEnabled ? <Bell size={13} /> : <BellOff size={13} />}
                      {s.alertsEnabled ? 'Alerts on' : 'Alerts off'}
                    </button>
                    {editingId !== s.id && (
                      <button
                        type="button"
                        onClick={() => startRename(s)}
                        className="btn btn-secondary btn-sm"
                        aria-label={`Rename ${s.name}`}
                        title="Rename"
                      >
                        <Pencil size={13} />
                      </button>
                    )}
                    {confirmId === s.id ? (
                      <span className="inline-flex items-center gap-1.5">
                        <button type="button" onClick={() => remove(s.id)} disabled={busyId === s.id} className="btn btn-danger btn-sm">
                          {busyId === s.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />} Delete
                        </button>
                        <button type="button" onClick={() => setConfirmId(null)} className="btn btn-secondary btn-sm">Cancel</button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(s.id)}
                        className="btn btn-secondary btn-sm"
                        aria-label={`Delete ${s.name}`}
                        title="Delete"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
