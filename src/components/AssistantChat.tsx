'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUp, Bot, BriefcaseBusiness, Loader2, RefreshCw, Sparkles, Trash2, UserRound } from 'lucide-react';
import type { AssistantJobCard } from '@/lib/ai/assistant';
import { Alert, MatchRing } from './ui';

interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  jobs?: AssistantJobCard[];
  filters?: string[];
  label?: string;
}

const QUICK_PROMPTS = [
  'Find remote customer service jobs paying at least $20/hour',
  'Show me entry-level jobs near me',
  'Find internships in marketing',
  'What jobs can I get without a degree?',
  'Which skills should I learn for a data analyst role?',
  'Find apprenticeships in healthcare',
  'Help me prepare for an interview for a job I am interested in',
  'Find high-paying jobs that match my skills',
];

export function AssistantChat({ initialMessages, providerLabel, aiConfigured }: { initialMessages: ChatItem[]; providerLabel: string; aiConfigured: boolean }) {
  const [messages, setMessages] = useState<ChatItem[]>(initialMessages);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setError('');
    setInput('');
    const tempId = `local-${Date.now()}`;
    setMessages((m) => [...m, { id: tempId, role: 'user', content: trimmed }]);
    setSending(true);
    try {
      const res = await fetch('/api/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: trimmed }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'The assistant could not answer right now.');
      setMessages((m) => [...m, { id: data.assistantMessageId || `a-${Date.now()}`, role: 'assistant', content: data.reply ?? '', jobs: data.jobs ?? [], filters: data.filters ?? [], label: data.label }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The assistant could not answer right now.');
    } finally {
      setSending(false);
    }
  }

  async function clearChat() {
    if (!window.confirm('Clear your conversation history? This cannot be undone.')) return;
    setClearing(true);
    setError('');
    try {
      const res = await fetch('/api/assistant', { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not clear the conversation.');
      setMessages([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not clear the conversation.');
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="card flex min-h-[62vh] flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-gradient-to-r from-brand-50 via-indigo-50/50 to-transparent px-5 py-4 dark:from-brand-950/50 dark:via-indigo-950/30">
          <div className="flex items-center gap-3">
            <span className="relative grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-indigo-600 text-white shadow-sm">
              <Bot size={19} />
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card bg-emerald-400" />
            </span>
            <div>
              <p className="font-display text-sm font-bold text-ink">JOBVANTA Career Assistant</p>
              <p className="text-[11px] text-muted">{aiConfigured ? `${providerLabel} · searches real jobs in JOBVANTA` : 'Built-in analysis · searches real jobs in JOBVANTA'}</p>
            </div>
          </div>
          {messages.length > 0 && (
            <button type="button" onClick={clearChat} disabled={clearing} className="btn btn-ghost btn-sm text-muted">{clearing ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />} Clear chat</button>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5" aria-live="polite">
          {messages.length === 0 && !sending && (
            <div className="mx-auto max-w-xl py-8 text-center">
              <span className="mx-auto mb-4 inline-grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-indigo-600 text-white shadow-[0_14px_30px_-10px_rgba(36,87,230,0.6)]"><Sparkles size={25} /></span>
              <h2 className="font-display text-xl font-extrabold tracking-tight text-ink">What can I help you find?</h2>
              <p className="mx-auto mt-2 text-sm leading-relaxed text-muted">Ask in plain English. I search the live JOBVANTA database, score results against your profile, and explain what fits. I never invent listings.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {QUICK_PROMPTS.slice(0, 4).map((p) => (
                  <button key={p} type="button" onClick={() => send(p)} className="cursor-pointer rounded-xl border border-line bg-card px-3.5 py-2 text-left text-xs font-medium text-ink transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:text-brand">{p}</button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'assistant' && (
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand text-white"><Bot size={16} /></span>
              )}
              <div className={`max-w-[88%] sm:max-w-[80%] ${m.role === 'user' ? 'order-first' : ''}`}>
                <div className={m.role === 'user' ? 'rounded-2xl rounded-tr-sm bg-brand px-4 py-2.5 text-sm leading-relaxed text-white' : 'rounded-2xl rounded-tl-sm border border-line bg-soft/60 px-4 py-3'}>
                  {m.role === 'user' ? m.content : <p className="generated-text text-ink">{m.content}</p>}
                </div>

                {m.role === 'assistant' && m.filters && m.filters.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-muted">Filters applied:</span>
                    {m.filters.map((f) => <span key={f} className="rounded-md bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand">{f}</span>)}
                  </div>
                )}

                {m.role === 'assistant' && m.jobs && m.jobs.length > 0 && (
                  <div className="mt-3 grid gap-2.5">
                    {m.jobs.map((job) => (
                      <Link key={job.id} href={job.link} className="group flex items-center gap-3 rounded-xl border border-line bg-card p-3 transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-soft">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand"><BriefcaseBusiness size={16} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-ink group-hover:text-brand">{job.title}</span>
                          <span className="block truncate text-xs text-muted">{job.companyName} · {job.location}{job.salaryText ? ` · ${job.salaryText}` : ''}</span>
                          {job.matchedSkills.length > 0 && <span className="mt-1 block truncate text-[11px] text-emerald-600 dark:text-emerald-400">Matches: {job.matchedSkills.slice(0, 4).join(', ')}</span>}
                        </span>
                        {job.matchScore != null && <MatchRing score={job.matchScore} size={40} stroke={4} className="shrink-0" />}
                      </Link>
                    ))}
                  </div>
                )}

                {m.role === 'assistant' && m.label && (
                  <p className="mt-1.5 text-[10px] text-muted">{m.label}</p>
                )}
              </div>
              {m.role === 'user' && (
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-ink text-card"><UserRound size={15} /></span>
              )}
            </div>
          ))}

          {sending && (
            <div className="flex gap-3">
              <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand text-white"><Bot size={16} /></span>
              <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-line bg-soft/60 px-4 py-3 text-sm text-muted">
                <Loader2 size={15} className="animate-spin text-brand" /> Searching real jobs and reading your profile…
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <div className="border-t border-line bg-card p-3 sm:p-4">
          {error && <Alert tone="error" className="mb-3">{error}</Alert>}
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-end gap-2">
            <label htmlFor="assistant-input" className="sr-only">Message the career assistant</label>
            <textarea
              id="assistant-input"
              className="textarea max-h-36 min-h-[46px] flex-1 resize-none py-3"
              rows={1}
              maxLength={1500}
              placeholder="Ask about jobs, salaries, skills, or interview prep…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
            />
            <button type="submit" disabled={sending || !input.trim()} className="btn btn-primary h-[46px] px-4" aria-label="Send message">
              {sending ? <Loader2 size={17} className="animate-spin" /> : <ArrowUp size={18} />}
            </button>
          </form>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">The assistant searches real listings and explains its reasoning. Recommendations are guidance, not guarantees. Press Enter to send, Shift+Enter for a new line.</p>
        </div>
      </div>

      {/* Sidebar */}
      <aside className="space-y-5">
        <div className="card p-5">
          <h3 className="font-display text-sm font-bold text-ink">Try asking</h3>
          <div className="mt-3 space-y-1.5">
            {QUICK_PROMPTS.slice(4).concat(QUICK_PROMPTS[1]!).map((p) => (
              <button key={p} type="button" disabled={sending} onClick={() => send(p)} className="block w-full cursor-pointer rounded-xl border border-line bg-card px-3 py-2.5 text-left text-xs font-medium leading-relaxed text-ink transition-colors hover:border-brand/40 hover:bg-brand-soft hover:text-brand disabled:opacity-50">
                {p}
              </button>
            ))}
          </div>
        </div>
        <div className="card p-5">
          <h3 className="font-display text-sm font-bold text-ink">How it answers</h3>
          <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-muted">
            <li className="flex gap-2"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" />Every job comes from the live JOBVANTA database, with a link to the listing.</li>
            <li className="flex gap-2"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" />Filters like salary, remote, and internships are applied to the real search.</li>
            <li className="flex gap-2"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" />Advice uses your profile facts. Missing info is called out, not invented.</li>
            <li className="flex gap-2"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" />Conversations are saved to your account so you can pick up where you left off.</li>
          </ul>
        </div>
        <button type="button" onClick={() => send('What can you help me with?')} disabled={sending} className="btn btn-secondary w-full"><RefreshCw size={14} /> Show capabilities</button>
      </aside>
    </div>
  );
}
