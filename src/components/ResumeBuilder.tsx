'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Briefcase, FileText, GraduationCap, Loader2, Plus, Save, Sparkles, UserRound, X } from 'lucide-react';
import type { EducationEntry, ExperienceEntry } from '@/lib/types';
import { parseCommaList } from '@/lib/utils';
import { Alert } from './ui';
import { cn } from '@/lib/utils';

interface BuilderUser {
  name: string;
  email: string;
  phone: string;
  location: string;
  desiredTitle: string;
  summary: string;
  skills: string[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
  certifications: string[];
  languages: string[];
}

const STEPS = [
  { id: 0, label: 'Basics', icon: UserRound },
  { id: 1, label: 'Experience', icon: Briefcase },
  { id: 2, label: 'Education', icon: GraduationCap },
  { id: 3, label: 'Skills & extras', icon: Sparkles },
  { id: 4, label: 'Review', icon: FileText },
];

export function ResumeBuilder({ user }: { user: BuilderUser }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [phone, setPhone] = useState(user.phone);
  const [location, setLocation] = useState(user.location);
  const [desiredTitle, setDesiredTitle] = useState(user.desiredTitle);
  const [summary, setSummary] = useState(user.summary);
  const [skills, setSkills] = useState(user.skills.join(', '));
  const [certifications, setCertifications] = useState(user.certifications.join(', '));
  const [languages, setLanguages] = useState(user.languages.join(', '));
  const [experience, setExperience] = useState<ExperienceEntry[]>(user.experience.length ? user.experience : [{ title: '', company: '', location: '', startDate: '', endDate: '', current: false, description: '' }]);
  const [education, setEducation] = useState<EducationEntry[]>(user.education.length ? user.education : [{ degree: '', field: '', institution: '', location: '', year: '' }]);
  const [makePrimary, setMakePrimary] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function next() {
    setError('');
    if (step === 0 && name.trim().length < 2) { setError('Enter your full name to continue.'); return; }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  async function submit() {
    setError('');
    if (name.trim().length < 2) { setError('Enter your full name.'); setStep(0); return; }
    if (parseCommaList(skills).length === 0) { setError('Add at least one skill so JOBVANTA can match jobs for you.'); setStep(3); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/resumes/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(), email: email.trim(), phone: phone.trim(), location: location.trim(), desiredTitle: desiredTitle.trim(), summary: summary.trim(),
          skills: parseCommaList(skills), certifications: parseCommaList(certifications), languages: parseCommaList(languages),
          experience: experience.filter((e) => e.title.trim() && e.company.trim()),
          education: education.filter((e) => e.degree.trim() && e.institution.trim()),
          makePrimary,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not build your resume.');
      router.push('/resume');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build your resume.');
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5">
        <Link href="/resume" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} /> Back to resumes</Link>
        <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Resume builder</h1>
        <p className="mt-1.5 text-sm text-muted">Answer a few questions and JOBVANTA will format a clean, ATS-friendly resume and fill your profile from it.</p>
      </div>

      {/* Steps */}
      <ol className="no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-1">
        {STEPS.map((s) => {
          const Icon = s.icon;
          return (
            <li key={s.id} className="shrink-0">
              <button type="button" onClick={() => { setError(''); setStep(s.id); }} className={cn('inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors', step === s.id ? 'border-brand bg-brand text-white' : s.id < step ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300' : 'border-line bg-card text-muted hover:text-ink')}>
                <Icon size={14} /> {s.id + 1}. {s.label}
              </button>
            </li>
          );
        })}
      </ol>

      {error && <Alert tone="error" className="mb-4">{error}</Alert>}

      <div className="card p-5 sm:p-7">
        {step === 0 && (
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Let&apos;s start with the basics</h2>
            <p className="mt-1 text-sm text-muted">Recruiters see this at the top of your resume. Use a phone and email you check regularly.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div><label htmlFor="b-name" className="label">Full name *</label><input id="b-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" /></div>
              <div><label htmlFor="b-title" className="label">Desired job title</label><input id="b-title" className="input" placeholder="e.g. Customer Support Specialist" value={desiredTitle} onChange={(e) => setDesiredTitle(e.target.value)} maxLength={160} /></div>
              <div><label htmlFor="b-email" className="label">Email</label><input id="b-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" /></div>
              <div><label htmlFor="b-phone" className="label">Phone</label><input id="b-phone" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={60} autoComplete="tel" /></div>
              <div className="sm:col-span-2"><label htmlFor="b-location" className="label">Location</label><input id="b-location" className="input" placeholder="City, State or City, Country" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={160} /></div>
              <div className="sm:col-span-2"><label htmlFor="b-summary" className="label">Professional summary</label><textarea id="b-summary" className="textarea" maxLength={2000} placeholder="Two or three sentences about your strengths and what you are looking for." value={summary} onChange={(e) => setSummary(e.target.value)} /></div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Work experience</h2><p className="mt-1 text-sm text-muted">Add your recent roles. Leave blank if you are entering the workforce for the first time.</p></div>
              <button type="button" onClick={() => setExperience((e) => [{ title: '', company: '', location: '', startDate: '', endDate: '', current: false, description: '' }, ...e])} className="btn btn-secondary btn-sm"><Plus size={14} /> Add role</button>
            </div>
            <div className="mt-5 space-y-4">
              {experience.map((exp, i) => (
                <div key={i} className="rounded-2xl border border-line bg-soft/30 p-4">
                  <div className="mb-3 flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wide text-muted">Role {i + 1}</p><button type="button" onClick={() => setExperience((arr) => arr.filter((_, j) => j !== i))} className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-muted hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50" aria-label="Remove role"><X size={15} /></button></div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><label className="label text-xs">Job title</label><input className="input py-2 text-sm" value={exp.title} onChange={(e) => setExperience((arr) => arr.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} /></div>
                    <div><label className="label text-xs">Company</label><input className="input py-2 text-sm" value={exp.company} onChange={(e) => setExperience((arr) => arr.map((x, j) => j === i ? { ...x, company: e.target.value } : x))} /></div>
                    <div><label className="label text-xs">Location</label><input className="input py-2 text-sm" value={exp.location ?? ''} onChange={(e) => setExperience((arr) => arr.map((x, j) => j === i ? { ...x, location: e.target.value } : x))} /></div>
                    <div className="grid grid-cols-2 gap-2">
                      <div><label className="label text-xs">Start</label><input className="input py-2 text-sm" placeholder="Jan 2023" value={exp.startDate ?? ''} onChange={(e) => setExperience((arr) => arr.map((x, j) => j === i ? { ...x, startDate: e.target.value } : x))} /></div>
                      <div><label className="label text-xs">End</label><input className="input py-2 text-sm" placeholder="Present" value={exp.endDate ?? ''} disabled={Boolean(exp.current)} onChange={(e) => setExperience((arr) => arr.map((x, j) => j === i ? { ...x, endDate: e.target.value } : x))} /></div>
                    </div>
                    <div className="sm:col-span-2"><label className="label text-xs">What did you do?</label><textarea className="textarea min-h-[80px] text-sm" maxLength={2000} placeholder="Describe your responsibilities and a result or two." value={exp.description ?? ''} onChange={(e) => setExperience((arr) => arr.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} /></div>
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted sm:col-span-2"><input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={Boolean(exp.current)} onChange={(e) => setExperience((arr) => arr.map((x, j) => j === i ? { ...x, current: e.target.checked, endDate: e.target.checked ? '' : x.endDate } : x))} /> I currently work here</label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Education</h2><p className="mt-1 text-sm text-muted">Add degrees, diplomas, bootcamps, or relevant programs.</p></div>
              <button type="button" onClick={() => setEducation((e) => [{ degree: '', field: '', institution: '', location: '', year: '' }, ...e])} className="btn btn-secondary btn-sm"><Plus size={14} /> Add education</button>
            </div>
            <div className="mt-5 space-y-4">
              {education.map((edu, i) => (
                <div key={i} className="rounded-2xl border border-line bg-soft/30 p-4">
                  <div className="mb-3 flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wide text-muted">Education {i + 1}</p><button type="button" onClick={() => setEducation((arr) => arr.filter((_, j) => j !== i))} className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-muted hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50" aria-label="Remove education"><X size={15} /></button></div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><label className="label text-xs">Degree or program</label><input className="input py-2 text-sm" placeholder="e.g. Bachelor of Science" value={edu.degree} onChange={(e) => setEducation((arr) => arr.map((x, j) => j === i ? { ...x, degree: e.target.value } : x))} /></div>
                    <div><label className="label text-xs">Institution</label><input className="input py-2 text-sm" value={edu.institution} onChange={(e) => setEducation((arr) => arr.map((x, j) => j === i ? { ...x, institution: e.target.value } : x))} /></div>
                    <div><label className="label text-xs">Field of study</label><input className="input py-2 text-sm" value={edu.field ?? ''} onChange={(e) => setEducation((arr) => arr.map((x, j) => j === i ? { ...x, field: e.target.value } : x))} /></div>
                    <div><label className="label text-xs">Year</label><input className="input py-2 text-sm" placeholder="e.g. 2024" value={edu.year ?? ''} onChange={(e) => setEducation((arr) => arr.map((x, j) => j === i ? { ...x, year: e.target.value } : x))} /></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Skills & extras</h2>
            <p className="mt-1 text-sm text-muted">Skills are the strongest signal for matching. Include tools, software, and people skills.</p>
            <div className="mt-5 grid gap-4">
              <div><label htmlFor="b-skills" className="label">Skills * <span className="font-normal text-muted">(comma separated)</span></label><textarea id="b-skills" className="textarea" placeholder="Customer service, Microsoft Excel, Scheduling, Communication…" value={skills} onChange={(e) => setSkills(e.target.value)} /><p className="hint">{parseCommaList(skills).length} skill(s) added</p></div>
              <div><label htmlFor="b-certs" className="label">Certifications <span className="font-normal text-muted">(comma separated)</span></label><input id="b-certs" className="input" placeholder="CPR, Google Analytics, CompTIA A+…" value={certifications} onChange={(e) => setCertifications(e.target.value)} /></div>
              <div><label htmlFor="b-langs" className="label">Languages <span className="font-normal text-muted">(comma separated)</span></label><input id="b-langs" className="input" placeholder="English, Spanish…" value={languages} onChange={(e) => setLanguages(e.target.value)} /></div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Review & save</h2>
            <p className="mt-1 text-sm text-muted">Check your details. JOBVANTA will save this as a resume and build your profile automatically.</p>
            <div className="mt-5 space-y-4 rounded-2xl border border-line bg-soft/40 p-5">
              <div><p className="font-display text-lg font-bold text-ink">{name || 'Your name'}</p><p className="text-sm text-muted">{desiredTitle || 'Desired title not set'} · {location || 'Location not set'}</p><p className="mt-1 text-xs text-muted">{[email, phone].filter(Boolean).join(' · ') || 'No contact details'}</p></div>
              {summary && <div><p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted">Summary</p><p className="text-sm leading-relaxed text-ink/85">{summary}</p></div>}
              <div><p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">Skills ({parseCommaList(skills).length})</p><div className="flex flex-wrap gap-1.5">{parseCommaList(skills).map((s) => <span key={s} className="rounded-md bg-card px-2 py-0.5 text-xs font-medium text-ink ring-1 ring-line">{s}</span>)}</div></div>
              <div><p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">Experience ({experience.filter((e) => e.title.trim() && e.company.trim()).length})</p>{experience.filter((e) => e.title.trim() && e.company.trim()).map((e, i) => <p key={i} className="text-sm text-ink">{e.title} — {e.company} <span className="text-xs text-muted">({e.startDate || '—'} – {e.current ? 'Present' : e.endDate || '—'})</span></p>)}{experience.every((e) => !e.title.trim() || !e.company.trim()) && <p className="text-xs text-muted">No roles added.</p>}</div>
              <div><p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">Education ({education.filter((e) => e.degree.trim() && e.institution.trim()).length})</p>{education.filter((e) => e.degree.trim() && e.institution.trim()).map((e, i) => <p key={i} className="text-sm text-ink">{e.degree} — {e.institution} <span className="text-xs text-muted">{e.year ? `(${e.year})` : ''}</span></p>)}{education.every((e) => !e.degree.trim() || !e.institution.trim()) && <p className="text-xs text-muted">No education added.</p>}</div>
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-2 text-sm text-muted"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--brand)]" checked={makePrimary} onChange={(e) => setMakePrimary(e.target.checked)} /><span>Make this my primary resume and update my profile and match scores from it</span></label>
          </div>
        )}

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} className="btn btn-secondary"><ArrowLeft size={15} /> Back</button>
          {step < STEPS.length - 1 ? (
            <button type="button" onClick={next} className="btn btn-primary">Continue <ArrowRight size={15} /></button>
          ) : (
            <button type="button" onClick={submit} disabled={busy} className="btn btn-primary">{busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {busy ? 'Building your resume…' : 'Build & save resume'}</button>
          )}
        </div>
      </div>
    </div>
  );
}
