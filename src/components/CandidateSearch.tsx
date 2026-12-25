'use client';

import { useCallback, useEffect, useState } from 'react';
import { BriefcaseBusiness, GraduationCap, Loader2, MapPin, Search, Send, ShieldCheck, Users, X } from 'lucide-react';
import { Alert, EmptyState } from './ui';

interface CandidateCard {
  id: string; name: string; headline: string; location: string; yearsExperience: number; highestEducation: string; skills: string[]; summary: string; careerPaths: string[]; languages: string[];
}

const EDU: Record<string, string> = { HIGH_SCHOOL: 'High school', ASSOCIATE: 'Associate degree', BACHELOR: 'Bachelor’s degree', MASTER: 'Master’s degree', DOCTORATE: 'Doctorate' };

export function CandidateSearch() {
  const [q, setQ] = useState('');
  const [skill, setSkill] = useState('');
  const [location, setLocation] = useState('');
  const [minYears, setMinYears] = useState('');
  const [applied, setApplied] = useState({ q: '', skill: '', location: '', minYears: '' });
  const [candidates, setCandidates] = useState<CandidateCard[]>([]);
  const [total, setTotal] = useState(0);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [target, setTarget] = useState<CandidateCard | null>(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgError, setMsgError] = useState('');

  const load = useCallback(async (filters: typeof applied) => {
    setLoading(true);
    setError('');
    try {
      const sp = new URLSearchParams();
      if (filters.q.trim()) sp.set('q', filters.q.trim());
      if (filters.skill.trim()) sp.set('skill', filters.skill.trim());
      if (filters.location.trim()) sp.set('location', filters.location.trim());
      if (filters.minYears && Number(filters.minYears) > 0) sp.set('minYears', filters.minYears);
      const res = await fetch(`/api/employer/candidates?${sp.toString()}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not search candidates.');
      setCandidates(data.candidates ?? []);
      setTotal(data.total ?? 0);
      setNotice(data.consentNotice ?? '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not search candidates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(applied); }, [applied, load]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setApplied({ q, skill, location, minYears });
  }

  function clear() {
    setQ(''); setSkill(''); setLocation(''); setMinYears('');
    setApplied({ q: '', skill: '', location: '', minYears: '' });
  }

  function openContact(c: CandidateCard) {
    setTarget(c);
    setSubject(`Opportunity at our company — ${c.headline || 'your profile'}`);
    setBody('');
    setMsg(''); setMsgError('');
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    setSending(true); setMsgError(''); setMsg('');
    try {
      const res = await fetch('/api/employer/candidates/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ candidateUserId: target.id, subject, body }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not send your message.');
      setMsg(`Message sent to ${target.name} through JOBVANTA.`);
      setBody('');
    } catch (err) { setMsgError(err instanceof Error ? err.message : 'Could not send your message.'); }
    finally { setSending(false); }
  }

  return (
    <div>
      <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs leading-relaxed text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
        <ShieldCheck size={16} className="mt-0.5 shrink-0" />
        <p>{notice || 'Only candidates who opted in to employer discovery are shown. Contact is sent through JOBVANTA, and candidates decide whether to reply.'} Candidates who have not opted in are never listed.</p>
      </div>

      <form onSubmit={submit} className="card mb-5 p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1fr_0.6fr_auto]">
          <div><label htmlFor="cs-q" className="label text-xs">Keywords</label><input id="cs-q" className="input py-2 text-sm" placeholder="Title, company, or name" value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} /></div>
          <div><label htmlFor="cs-skill" className="label text-xs">Skill</label><input id="cs-skill" className="input py-2 text-sm" placeholder="e.g. Python, Excel, Sales" value={skill} onChange={(e) => setSkill(e.target.value)} maxLength={80} /></div>
          <div><label htmlFor="cs-loc" className="label text-xs">Location</label><input id="cs-loc" className="input py-2 text-sm" placeholder="City or country" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={100} /></div>
          <div><label htmlFor="cs-years" className="label text-xs">Min. years</label><input id="cs-years" type="number" min={0} max={50} className="input py-2 text-sm" placeholder="0" value={minYears} onChange={(e) => setMinYears(e.target.value)} /></div>
          <div className="flex items-end gap-2"><button type="submit" className="btn btn-primary flex-1 py-2"><Search size={15} /> Search</button></div>
        </div>
        {(applied.q || applied.skill || applied.location || applied.minYears) && <button type="button" onClick={clear} className="mt-2 cursor-pointer text-xs font-bold text-brand hover:underline">Clear filters</button>}
      </form>

      {error && <Alert tone="error" className="mb-4">{error}</Alert>}

      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-ink" aria-live="polite">{loading ? 'Searching…' : `${total} opted-in candidate${total === 1 ? '' : 's'} found`}</p>
        {loading && <Loader2 size={16} className="animate-spin text-brand" />}
      </div>

      {!loading && candidates.length === 0 ? (
        <EmptyState icon={Users} title="No candidates match yet" description="Try fewer filters or a broader skill keyword. Only candidates who turned on “Appear in employer candidate search” and “Open to work” in their settings appear here." action={<button type="button" onClick={clear} className="btn btn-secondary btn-sm">Clear filters</button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {candidates.map((c) => (
            <article key={c.id} className="card flex h-full flex-col p-5">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-soft font-display text-sm font-bold text-brand">{c.name.slice(0, 2).toUpperCase()}</span>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold tracking-tight text-ink">{c.name}</h2>
                  <p className="mt-0.5 text-xs text-muted">{c.headline || c.careerPaths[0] || 'Open to work'}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted"><span className="inline-flex items-center gap-1"><MapPin size={11} />{c.location || 'Location not set'}</span><span className="inline-flex items-center gap-1"><BriefcaseBusiness size={11} />{c.yearsExperience} yr exp</span>{EDU[c.highestEducation] && <span className="inline-flex items-center gap-1"><GraduationCap size={11} />{EDU[c.highestEducation]}</span>}</p>
                </div>
              </div>
              {c.summary && <p className="mt-3 text-xs leading-relaxed text-muted line-clamp-3">{c.summary}</p>}
              {c.skills.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{c.skills.slice(0, 8).map((s) => <span key={s} className="rounded-md bg-soft px-2 py-0.5 text-[11px] font-medium text-ink">{s}</span>)}{c.skills.length > 8 && <span className="text-[11px] text-muted">+{c.skills.length - 8}</span>}</div>}
              <div className="mt-auto pt-4"><button type="button" onClick={() => openContact(c)} className="btn btn-primary btn-sm w-full"><Send size={13} /> Contact {c.name.split(' ')[0]}</button></div>
            </article>
          ))}
        </div>
      )}

      {target && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Contact candidate">
          <div className="modal-panel max-w-lg">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Message {target.name}</h2>
                <p className="mt-1 text-sm text-muted">{target.headline || 'Opted-in candidate'} · {target.location || 'Location not set'}</p>
              </div>
              <button type="button" onClick={() => setTarget(null)} className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:bg-soft" aria-label="Close"><X size={18} /></button>
            </div>
            {msg && <Alert tone="success" className="mb-4">{msg}</Alert>}
            {msgError && <Alert tone="error" className="mb-4">{msgError}</Alert>}
            <p className="mb-4 rounded-xl bg-soft p-3 text-[11px] leading-relaxed text-muted">This candidate opted in to employer outreach. Your message arrives in their JOBVANTA notifications. Their personal email is never shared with you.</p>
            <form onSubmit={sendMessage} className="space-y-4">
              <div><label htmlFor="cand-subject" className="label">Subject</label><input id="cand-subject" className="input" maxLength={160} value={subject} onChange={(e) => setSubject(e.target.value)} required /></div>
              <div><label htmlFor="cand-body" className="label">Message</label><textarea id="cand-body" className="textarea min-h-[130px]" maxLength={5000} placeholder="Introduce yourself and the opportunity. Mention why their profile stood out." value={body} onChange={(e) => setBody(e.target.value)} required /></div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setTarget(null)} className="btn btn-secondary">Close</button>
                <button type="submit" disabled={sending || body.trim().length < 5} className="btn btn-primary">{sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Send message</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
