'use client';

import { useState } from 'react';
import { Check, ClipboardCopy, FilePenLine, Loader2, MessageSquareText, Save, Sparkles, Wand2 } from 'lucide-react';
import { Alert } from './ui';
import { cn } from '@/lib/utils';

type ToolId = 'cover' | 'tailor' | 'interview' | 'recruiter';

interface InterviewQuestion {
  question: string;
  why: string;
  suggestedAnswer: string;
  tips: string[];
}

interface ToolState {
  provider?: string;
  label?: string;
  usedAI?: boolean;
  content?: string;
  changes?: string[];
  questions?: InterviewQuestion[];
}

const TOOLS: Array<{ id: ToolId; label: string; short: string; icon: typeof Wand2; endpoint: string }> = [
  { id: 'cover', label: 'Cover letter', short: 'A tailored draft grounded in your profile', icon: FilePenLine, endpoint: '/api/ai/cover-letter' },
  { id: 'tailor', label: 'Tailor resume', short: 'A role-focused revision of your resume text', icon: Wand2, endpoint: '/api/ai/tailor-resume' },
  { id: 'interview', label: 'Interview prep', short: 'Likely questions with answer outlines', icon: MessageSquareText, endpoint: '/api/ai/interview' },
  { id: 'recruiter', label: 'Recruiter message', short: 'A short, professional outreach note', icon: Sparkles, endpoint: '/api/ai/recruiter-message' },
];

function interviewToText(qs: InterviewQuestion[]): string {
  return qs.map((q, i) => `${i + 1}. ${q.question}\nWhy it comes up: ${q.why}\nSuggested outline: ${q.suggestedAnswer}\nTips: ${q.tips.join(' ')}`).join('\n\n');
}

export function AITools({ jobId, jobTitle, companyName, applicationId }: { jobId: string; jobTitle: string; companyName: string; applicationId: string | null }) {
  const [active, setActive] = useState<ToolId>('cover');
  const [states, setStates] = useState<Partial<Record<ToolId, ToolState>>>({});
  const [loading, setLoading] = useState<ToolId | null>(null);
  const [error, setError] = useState('');
  const [appId, setAppId] = useState(applicationId);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  const tool = TOOLS.find((t) => t.id === active)!;
  const state = states[active];
  const currentText = active === 'interview' && state?.questions ? interviewToText(state.questions) : state?.content ?? '';

  async function generate(id: ToolId = active) {
    setLoading(id);
    setError('');
    setSaveMsg('');
    try {
      const t = TOOLS.find((x) => x.id === id)!;
      const res = await fetch(t.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not generate this right now.');
      setStates((prev) => ({ ...prev, [id]: data as ToolState }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not generate this right now.');
    } finally {
      setLoading(null);
    }
  }

  async function copy() {
    if (!currentText) return;
    try {
      await navigator.clipboard.writeText(currentText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Copy failed. Select the text and copy it manually.');
    }
  }

  async function saveToApplication() {
    if (!currentText) return;
    setSaving(true);
    setError('');
    setSaveMsg('');
    try {
      let id = appId;
      if (!id) {
        const created = await fetch('/api/applications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId, status: 'SAVED' }) });
        const cdata = await created.json().catch(() => ({}));
        if (!created.ok || !cdata?.application?.id) throw new Error(cdata?.error || 'Could not create a tracker entry.');
        id = cdata.application.id as string;
        setAppId(id);
      }
      const field = active === 'cover' ? 'coverLetter' : active === 'tailor' ? 'tailoredResume' : 'notes';
      const body: Record<string, string> = {};
      if (active === 'cover' || active === 'tailor') {
        body[field] = currentText;
      } else {
        body.notes = `AI ${tool.label} for ${jobTitle} at ${companyName}:\n\n${currentText}`.slice(0, 8000);
      }
      const res = await fetch(`/api/applications/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not save to your application.');
      setSaveMsg(active === 'cover' ? 'Saved as the cover letter on this application.' : active === 'tailor' ? 'Saved as the tailored resume on this application.' : 'Saved to the notes on this application.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save to your application.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card overflow-hidden" aria-label="AI application tools">
      <div className="border-b border-line bg-gradient-to-r from-brand-50 via-indigo-50/60 to-transparent px-5 py-5 dark:from-brand-950/50 dark:via-indigo-950/30 sm:px-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white shadow-sm"><Sparkles size={19} /></span>
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">AI application tools</h2>
            <p className="mt-1 text-sm text-muted">Create materials for <span className="font-semibold text-ink">{jobTitle}</span> at {companyName}. Everything is grounded only in the facts in your profile and this listing.</p>
          </div>
        </div>
        <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto pb-1">
          {TOOLS.map((t) => {
            const Icon = t.icon;
            const has = Boolean(states[t.id]);
            return (
              <button key={t.id} type="button" onClick={() => { setActive(t.id); setError(''); setSaveMsg(''); }} className={cn('inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all', active === t.id ? 'border-brand bg-brand text-white shadow-sm' : 'border-line bg-card text-muted hover:text-ink')}>
                <Icon size={14} /> {t.label} {has && <span className={cn('h-1.5 w-1.5 rounded-full', active === t.id ? 'bg-white' : 'bg-emerald-500')} />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-ink">{tool.label}</h3>
            <p className="mt-0.5 text-xs text-muted">{tool.short}</p>
          </div>
          <button type="button" onClick={() => generate()} disabled={loading !== null} className="btn btn-primary btn-sm">
            {loading === active ? <Loader2 size={14} className="animate-spin" /> : state ? <Sparkles size={14} /> : <Wand2 size={14} />}
            {loading === active ? 'Generating…' : state ? 'Generate again' : `Generate ${tool.label.toLowerCase()}`}
          </button>
        </div>

        {error && <Alert tone="error" className="mb-4">{error}</Alert>}
        {saveMsg && <Alert tone="success" className="mb-4">{saveMsg}</Alert>}

        {!state && loading !== active && (
          <div className="rounded-2xl border border-dashed border-line bg-soft/50 px-5 py-8 text-center">
            <span className="mx-auto mb-3 inline-grid h-10 w-10 place-items-center rounded-xl bg-card text-brand shadow-sm"><tool.icon size={18} /></span>
            <p className="text-sm font-semibold text-ink">Nothing generated yet</p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">Click the button above to create your {tool.label.toLowerCase()} for this role. Nothing is posted or sent anywhere automatically.</p>
          </div>
        )}

        {loading === active && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-line bg-soft/50 px-5 py-10 text-center">
            <Loader2 size={22} className="mb-3 animate-spin text-brand" />
            <p className="text-sm font-semibold text-ink">Working on your {tool.label.toLowerCase()}…</p>
            <p className="mt-1 text-xs text-muted">Reading the job and your profile.</p>
          </div>
        )}

        {state && loading !== active && (
          <div>
            {state.label && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className={cn('badge', state.usedAI ? 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300' : 'bg-soft text-muted')}>
                  <Sparkles size={11} /> {state.usedAI ? 'AI-assisted' : 'Built-in analysis'}
                </span>
                {state.label && <span className="text-[11px] text-muted">{state.label}</span>}
              </div>
            )}

            {active === 'interview' && state.questions ? (
              <div className="space-y-3">
                {state.questions.map((q, i) => (
                  <details key={i} className="group rounded-2xl border border-line bg-card open:shadow-soft" open={i === 0}>
                    <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3.5">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-brand-soft text-[11px] font-bold text-brand">{i + 1}</span>
                      <span className="flex-1 text-sm font-semibold leading-snug text-ink">{q.question}</span>
                    </summary>
                    <div className="space-y-3 border-t border-line px-4 py-4 text-sm">
                      <div><p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted">Why it comes up</p><p className="leading-relaxed text-muted">{q.why}</p></div>
                      <div><p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted">Suggested answer outline</p><p className="generated-text text-ink">{q.suggestedAnswer}</p></div>
                      {q.tips?.length > 0 && (
                        <div>
                          <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted">Tips</p>
                          <ul className="space-y-1">{q.tips.map((tip, j) => <li key={j} className="flex gap-2 text-xs leading-relaxed text-muted"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" />{tip}</li>)}</ul>
                        </div>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            ) : active === 'tailor' && state.changes && state.changes.length > 0 ? (
              <>
                <div className="mb-4 rounded-2xl border border-line bg-soft/60 p-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">What changed and why</p>
                  <ul className="space-y-1.5">{state.changes.map((c, i) => <li key={i} className="flex gap-2 text-xs leading-relaxed text-muted"><Check size={13} className="mt-0.5 shrink-0 text-emerald-500" />{c}</li>)}</ul>
                </div>
                <div className="generated-text max-h-[420px] overflow-y-auto whitespace-pre-wrap rounded-2xl border border-line bg-soft/40 p-4 text-ink">{state.content}</div>
              </>
            ) : (
              <div className="generated-text whitespace-pre-wrap rounded-2xl border border-line bg-soft/40 p-4 text-ink">{state.content}</div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" onClick={copy} className="btn btn-secondary btn-sm">{copied ? <Check size={14} className="text-emerald-500" /> : <ClipboardCopy size={14} />} {copied ? 'Copied' : 'Copy text'}</button>
              <button type="button" onClick={saveToApplication} disabled={saving} className="btn btn-soft btn-sm">{saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save to application</button>
              {appId && <span className="text-[11px] text-muted">Linked to your tracker entry.</span>}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-muted">Generated drafts can contain mistakes. Review and edit before you use them. JOBVANTA never sends messages or applications on your behalf.</p>
          </div>
        )}
      </div>
    </section>
  );
}
