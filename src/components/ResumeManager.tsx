'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight, Award, BarChart3, BadgeCheck, CheckCircle2, ChevronRight, Download, FileText, Loader2, Plus, Save, Sparkles, Star, Trash2, Upload, Wand2, X,
} from 'lucide-react';
import type { EducationEntry, ExperienceEntry, ParsedResume } from '@/lib/types';
import { EDUCATION_LABELS, cn, formatDate, parseCommaList } from '@/lib/utils';
import { Alert, MatchRing } from './ui';

interface ResumeJson {
  id: string;
  name: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  isPrimary: boolean;
  parseStatus: string;
  rawText: string;
  parsedData: ParsedResume;
  atsScore: number;
  source: string;
  hasFile: boolean;
  createdAt: string;
  updatedAt: string;
}

const EDU_LEVELS = ['UNKNOWN', 'NONE', 'HIGH_SCHOOL', 'ASSOCIATE', 'BACHELOR', 'MASTER', 'DOCTORATE'];

interface EditState {
  name: string;
  summary: string;
  skills: string;
  certifications: string;
  languages: string;
  yearsExperience: string;
  highestEducation: string;
  experience: ExperienceEntry[];
  education: EducationEntry[];
}

function toEdit(r: ResumeJson): EditState {
  const p = r.parsedData;
  return {
    name: r.name,
    summary: p.summary ?? '',
    skills: (p.skills ?? []).join(', '),
    certifications: (p.certifications ?? []).join(', '),
    languages: (p.languages ?? []).join(', '),
    yearsExperience: String(p.yearsExperience ?? 0),
    highestEducation: p.highestEducation ?? 'UNKNOWN',
    experience: Array.isArray(p.experience) ? p.experience : [],
    education: Array.isArray(p.education) ? p.education : [],
  };
}

export function ResumeManager({ initialResumes, welcome = false }: { initialResumes: ResumeJson[]; welcome?: boolean }) {
  const router = useRouter();
  const [resumes, setResumes] = useState<ResumeJson[]>(initialResumes);
  const [selectedId, setSelectedId] = useState<string | null>(initialResumes.find((r) => r.isPrimary)?.id ?? initialResumes[0]?.id ?? null);
  const [edit, setEdit] = useState<EditState | null>(initialResumes.length ? toEdit(initialResumes.find((r) => r.isPrimary) ?? initialResumes[0]!) : null);
  const [file, setFile] = useState<File | null>(null);
  const [uploadName, setUploadName] = useState('');
  const [makePrimary, setMakePrimary] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [compare, setCompare] = useState(false);

  const selected = resumes.find((r) => r.id === selectedId) ?? null;

  const refreshList = useCallback(async (selectId?: string | null) => {
    const res = await fetch('/api/resumes', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    const list: ResumeJson[] = data.resumes ?? [];
    setResumes(list);
    const next = list.find((r) => r.id === selectId) ?? list.find((r) => r.isPrimary) ?? list[0] ?? null;
    setSelectedId(next?.id ?? null);
    setEdit(next ? toEdit(next) : null);
    setDirty(false);
    return list;
  }, []);

  function pick(r: ResumeJson) {
    setSelectedId(r.id);
    setEdit(toEdit(r));
    setDirty(false);
    setError('');
    setMessage('');
  }

  function patchEdit(next: Partial<EditState>) {
    setEdit((e) => (e ? { ...e, ...next } : e));
    setDirty(true);
    setMessage('');
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    setUploadError('');
    setMessage('');
    if (!file) {
      setUploadError('Choose a PDF, DOCX, or TXT file first.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setUploadError('Resume files must be 8 MB or smaller.');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.set('resume', file);
      fd.set('name', uploadName);
      if (makePrimary) fd.set('makePrimary', 'true');
      const res = await fetch('/api/resumes', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not upload your resume.');
      setFile(null);
      setUploadName('');
      const input = document.getElementById('resume-file') as HTMLInputElement | null;
      if (input) input.value = '';
      await refreshList(data.resume?.id);
      setMessage(data.profileUpdated ? 'Resume uploaded, parsed, and set as primary. Your profile has been updated from it.' : 'Resume uploaded and parsed. Make it primary to update your profile from it.');
      router.refresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not upload your resume.');
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    if (!selected || !edit) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const parsedData = {
        ...selected.parsedData,
        summary: edit.summary.trim(),
        skills: parseCommaList(edit.skills),
        certifications: parseCommaList(edit.certifications),
        languages: parseCommaList(edit.languages),
        yearsExperience: Math.max(0, Math.min(60, Number(edit.yearsExperience) || 0)),
        highestEducation: edit.highestEducation as ParsedResume['highestEducation'],
        experience: edit.experience.filter((x) => x.title.trim() && x.company.trim()).map((x) => ({ ...x, title: x.title.trim(), company: x.company.trim() })),
        education: edit.education.filter((x) => x.degree.trim() && x.institution.trim()).map((x) => ({ ...x, degree: x.degree.trim(), institution: x.institution.trim() })),
      };
      const res = await fetch(`/api/resumes/${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: edit.name.trim() || selected.name, parsedData }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not save your resume.');
      setResumes((prev) => prev.map((r) => (r.id === selected.id ? data.resume : r)));
      setEdit(toEdit(data.resume));
      setDirty(false);
      setMessage(selected.isPrimary ? 'Resume saved. Your profile has been updated from the primary resume.' : 'Resume saved.');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your resume.');
    } finally {
      setSaving(false);
    }
  }

  async function promotePrimary(id: string) {
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/resumes/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isPrimary: true }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not update the primary resume.');
      await refreshList(id);
      setMessage('This resume is now primary. Your profile has been updated from it.');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the primary resume.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(r: ResumeJson) {
    if (!window.confirm(`Delete "${r.name}"? This cannot be undone.`)) return;
    setDeleting(true);
    setError('');
    try {
      const res = await fetch(`/api/resumes/${r.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not delete this resume.');
      await refreshList(null);
      setMessage('Resume deleted.');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete this resume.');
    } finally {
      setDeleting(false);
    }
  }

  const atsNotes = selected?.parsedData?.atsNotes ?? [];
  const atsScore = selected?.atsScore ?? 0;

  return (
    <div className="space-y-6">
      {compare && resumes.length >= 2 && (
        <ResumeComparePanel
          resumes={resumes}
          saving={saving}
          onClose={() => setCompare(false)}
          onPromote={(id) => promotePrimary(id)}
          onOpen={(r) => {
            pick(r);
            setCompare(false);
          }}
        />
      )}
    <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      {/* Left: upload + list */}
      <div className="space-y-5">
        <form onSubmit={upload} className="card p-5">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand"><Upload size={17} /></span>
            <div>
              <h2 className="font-display text-base font-bold text-ink">Upload a resume</h2>
              <p className="text-xs text-muted">PDF, DOCX, or TXT · up to 8 MB</p>
            </div>
          </div>
          {uploadError && <Alert tone="error" className="mb-3">{uploadError}</Alert>}
          <label htmlFor="resume-file" className="group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-line bg-soft/40 px-4 py-6 text-center transition-colors hover:border-brand/50 hover:bg-brand-soft/40">
            <Upload size={20} className="mb-2 text-brand" />
            <span className="text-sm font-semibold text-ink">{file ? file.name : 'Click to choose a file'}</span>
            <span className="mt-0.5 text-[11px] text-muted">{file ? `${(file.size / 1024).toFixed(0)} KB ready to upload` : 'We read skills, experience, education, and more'}</span>
            <input id="resume-file" type="file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setUploadError(''); }} />
          </label>
          <div className="mt-3">
            <label htmlFor="resume-name" className="label text-xs">Resume label <span className="font-normal text-muted">(optional)</span></label>
            <input id="resume-name" className="input py-2 text-sm" maxLength={80} placeholder="e.g. Product Designer resume" value={uploadName} onChange={(e) => setUploadName(e.target.value)} />
          </div>
          <label className="mt-3 flex cursor-pointer items-start gap-2 text-xs text-muted">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--brand)]" checked={makePrimary} onChange={(e) => setMakePrimary(e.target.checked)} />
            <span>Make primary and update my profile from this resume</span>
          </label>
          <button type="submit" disabled={uploading || !file} className="btn btn-primary mt-4 w-full">
            {uploading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {uploading ? 'Uploading & parsing…' : 'Upload & parse resume'}
          </button>
          <div className="mt-3 border-t border-line pt-3 text-center">
            <Link href="/resume/builder" className="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline"><Wand2 size={13} /> No resume? Build one step by step <ArrowUpRight size={12} /></Link>
          </div>
        </form>

        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between gap-2 px-1">
            <h2 className="font-display text-sm font-bold text-ink">Your resumes</h2>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-muted">{resumes.length} saved</span>
              {resumes.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setCompare((v) => !v)}
                  aria-pressed={compare}
                  aria-controls="resume-compare"
                  className={cn('btn btn-sm', compare ? 'btn-primary' : 'btn-secondary')}
                >
                  <BarChart3 size={13} /> {compare ? 'Hide compare' : 'Compare'}
                </button>
              )}
            </div>
          </div>
          {resumes.length === 0 ? (
            <p className="px-2 py-5 text-center text-xs leading-relaxed text-muted">No resumes yet. Upload one above or use the guided builder to create your first.</p>
          ) : (
            <div className="space-y-2">
              {resumes.map((r) => (
                <button key={r.id} type="button" onClick={() => pick(r)} className={cn('block w-full cursor-pointer rounded-xl border p-3 text-left transition-all', r.id === selectedId ? 'border-brand bg-brand-soft' : 'border-line bg-card hover:border-brand/30')}>
                  <div className="flex items-start gap-2.5">
                    <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-lg', r.id === selectedId ? 'bg-brand text-white' : 'bg-soft text-muted')}><FileText size={16} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-ink">{r.name}</p>
                      <p className="mt-0.5 truncate text-[11px] text-muted">{r.source === 'BUILDER' ? 'Built on JOBVANTA' : r.filename} · {formatDate(r.createdAt, { month: 'short', day: 'numeric' })}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {r.isPrimary && <span className="badge bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"><Star size={10} fill="currentColor" /> Primary</span>}
                        <span className="badge bg-card text-muted ring-1 ring-line">ATS {r.atsScore}</span>
                      </div>
                    </div>
                    <ChevronRight size={15} className="mt-2 shrink-0 text-muted" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: detail/editor */}
      <div className="min-w-0">
        {message && <Alert tone="success" className="mb-4">{message}</Alert>}
        {error && <Alert tone="error" className="mb-4">{error}</Alert>}

        {!selected || !edit ? (
          <div className="card flex flex-col items-center justify-center px-6 py-14 text-center">
            <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand"><FileText size={26} /></span>
            <h2 className="font-display text-xl font-extrabold tracking-tight text-ink">Your resume powers your matches</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">Upload a PDF, DOCX, or TXT file and JOBVANTA will extract your skills, work history, education, and certifications into an editable profile. You can also build a resume from scratch.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link href="/resume/builder" className="btn btn-primary"><Wand2 size={16} /> Build a resume</Link>
              <Link href="/jobs" className="btn btn-secondary">Browse jobs first</Link>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {welcome && !dirty && <Alert tone="info">Welcome! {resumes.some((r) => r.isPrimary) ? 'Your resume is ready. Review the extracted details below and save any corrections.' : 'Upload a resume or build one to power your matches.'}</Alert>}

            {/* ATS + actions */}
            <div className="card p-5 sm:p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-4">
                  <MatchRing score={atsScore} size={72} stroke={7} />
                  <div>
                    <p className="eyebrow">Resume health</p>
                    <h2 className="mt-1 font-display text-xl font-extrabold tracking-tight text-ink">{selected.name}</h2>
                    <p className="mt-1 text-xs text-muted">
                      {atsScore >= 80 ? 'Strong structure — a good foundation for applications.' : atsScore >= 60 ? 'Decent structure. A few fixes will make it stronger.' : 'Needs some work. See the suggestions below.'} ATS score is a formatting guide, not a hiring prediction.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!selected.isPrimary && <button type="button" onClick={() => promotePrimary(selected.id)} disabled={saving} className="btn btn-secondary btn-sm"><Star size={14} /> Make primary</button>}
                  <a href={`/api/resumes/${selected.id}/file`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm"><Download size={14} /> View file</a>
                  <button type="button" onClick={() => remove(selected)} disabled={deleting} className="btn btn-ghost btn-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"><Trash2 size={14} /> Delete</button>
                </div>
              </div>

              {atsNotes.length > 0 && (
                <div className="mt-5 rounded-2xl border border-line bg-soft/50 p-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Suggestions to improve this resume</p>
                  <ul className="grid gap-1.5 sm:grid-cols-2">
                    {atsNotes.map((n, i) => <li key={i} className="flex gap-2 text-xs leading-relaxed text-muted"><CheckCircle2 size={13} className="mt-0.5 shrink-0 text-brand" />{n}</li>)}
                  </ul>
                </div>
              )}
            </div>

            {!selected.isPrimary && (
              <Alert tone="warning">This resume is not primary. Edits are saved here, but your profile and match scores only update from the primary resume. Choose <strong>Make primary</strong> to use it for matching.</Alert>
            )}

            {/* Basics & summary */}
            <div className="card p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-ink">Resume details</h3>
                <span className="text-[11px] text-muted">{selected.isPrimary ? 'Saving updates your profile too' : 'Primary resume controls your profile'}</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="r-name" className="label">Resume label</label>
                  <input id="r-name" className="input" maxLength={80} value={edit.name} onChange={(e) => patchEdit({ name: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="r-summary" className="label">Professional summary</label>
                  <textarea id="r-summary" className="textarea" maxLength={3000} value={edit.summary} onChange={(e) => patchEdit({ summary: e.target.value })} placeholder="A short overview of who you are and what you do best." />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="r-skills" className="label">Skills <span className="font-normal text-muted">(comma separated)</span></label>
                  <textarea id="r-skills" className="textarea min-h-[70px]" value={edit.skills} onChange={(e) => patchEdit({ skills: e.target.value })} placeholder="Project management, Python, Customer service, Excel…" />
                </div>
                <div>
                  <label htmlFor="r-years" className="label">Years of experience</label>
                  <input id="r-years" type="number" min={0} max={60} step={0.5} className="input" value={edit.yearsExperience} onChange={(e) => patchEdit({ yearsExperience: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="r-edu-level" className="label">Highest education</label>
                  <select id="r-edu-level" className="select" value={edit.highestEducation} onChange={(e) => patchEdit({ highestEducation: e.target.value })}>
                    {EDU_LEVELS.map((l) => <option key={l} value={l}>{EDUCATION_LABELS[l] ?? l}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="r-certs" className="label">Certifications <span className="font-normal text-muted">(comma separated)</span></label>
                  <textarea id="r-certs" className="textarea min-h-[70px]" value={edit.certifications} onChange={(e) => patchEdit({ certifications: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="r-langs" className="label">Languages <span className="font-normal text-muted">(comma separated)</span></label>
                  <textarea id="r-langs" className="textarea min-h-[70px]" value={edit.languages} onChange={(e) => patchEdit({ languages: e.target.value })} />
                </div>
              </div>
            </div>

            {/* Experience */}
            <div className="card p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-ink">Work experience</h3>
                <button type="button" onClick={() => patchEdit({ experience: [{ title: '', company: '', location: '', startDate: '', endDate: '', current: false, description: '' }, ...edit.experience] })} className="btn btn-secondary btn-sm"><Plus size={14} /> Add role</button>
              </div>
              {edit.experience.length === 0 && <p className="text-sm text-muted">No work experience extracted yet. Add a role so JOBVANTA can match your seniority and history.</p>}
              <div className="space-y-4">
                {edit.experience.map((exp, i) => (
                  <div key={i} className="rounded-2xl border border-line bg-soft/30 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-wide text-muted">Role {i + 1}</p>
                      <button type="button" onClick={() => patchEdit({ experience: edit.experience.filter((_, j) => j !== i) })} className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-muted hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50" aria-label="Remove role"><X size={15} /></button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div><label className="label text-xs">Job title</label><input className="input py-2 text-sm" value={exp.title} onChange={(e) => { const next = [...edit.experience]; next[i] = { ...exp, title: e.target.value }; patchEdit({ experience: next }); }} /></div>
                      <div><label className="label text-xs">Company</label><input className="input py-2 text-sm" value={exp.company} onChange={(e) => { const next = [...edit.experience]; next[i] = { ...exp, company: e.target.value }; patchEdit({ experience: next }); }} /></div>
                      <div><label className="label text-xs">Location</label><input className="input py-2 text-sm" value={exp.location ?? ''} onChange={(e) => { const next = [...edit.experience]; next[i] = { ...exp, location: e.target.value }; patchEdit({ experience: next }); }} /></div>
                      <div className="grid grid-cols-2 gap-2">
                        <div><label className="label text-xs">Start</label><input className="input py-2 text-sm" placeholder="Jan 2022" value={exp.startDate ?? ''} onChange={(e) => { const next = [...edit.experience]; next[i] = { ...exp, startDate: e.target.value }; patchEdit({ experience: next }); }} /></div>
                        <div><label className="label text-xs">End</label><input className="input py-2 text-sm" placeholder="Present" value={exp.endDate ?? ''} disabled={Boolean(exp.current)} onChange={(e) => { const next = [...edit.experience]; next[i] = { ...exp, endDate: e.target.value }; patchEdit({ experience: next }); }} /></div>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="label text-xs">Description</label>
                        <textarea className="textarea min-h-[80px] text-sm" maxLength={2000} value={exp.description ?? ''} onChange={(e) => { const next = [...edit.experience]; next[i] = { ...exp, description: e.target.value }; patchEdit({ experience: next }); }} />
                      </div>
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted sm:col-span-2">
                        <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={Boolean(exp.current)} onChange={(e) => { const next = [...edit.experience]; next[i] = { ...exp, current: e.target.checked, endDate: e.target.checked ? '' : exp.endDate }; patchEdit({ experience: next }); }} />
                        I currently work here
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Education */}
            <div className="card p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-ink">Education</h3>
                <button type="button" onClick={() => patchEdit({ education: [{ degree: '', field: '', institution: '', location: '', year: '' }, ...edit.education] })} className="btn btn-secondary btn-sm"><Plus size={14} /> Add education</button>
              </div>
              {edit.education.length === 0 && <p className="text-sm text-muted">No education extracted yet. Add a degree, diploma, or program if you have one.</p>}
              <div className="space-y-4">
                {edit.education.map((edu, i) => (
                  <div key={i} className="rounded-2xl border border-line bg-soft/30 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-wide text-muted">Education {i + 1}</p>
                      <button type="button" onClick={() => patchEdit({ education: edit.education.filter((_, j) => j !== i) })} className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-muted hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50" aria-label="Remove education"><X size={15} /></button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div><label className="label text-xs">Degree or program</label><input className="input py-2 text-sm" value={edu.degree} onChange={(e) => { const next = [...edit.education]; next[i] = { ...edu, degree: e.target.value }; patchEdit({ education: next }); }} /></div>
                      <div><label className="label text-xs">Institution</label><input className="input py-2 text-sm" value={edu.institution} onChange={(e) => { const next = [...edit.education]; next[i] = { ...edu, institution: e.target.value }; patchEdit({ education: next }); }} /></div>
                      <div><label className="label text-xs">Field of study</label><input className="input py-2 text-sm" value={edu.field ?? ''} onChange={(e) => { const next = [...edit.education]; next[i] = { ...edu, field: e.target.value }; patchEdit({ education: next }); }} /></div>
                      <div><label className="label text-xs">Year</label><input className="input py-2 text-sm" value={edu.year ?? ''} onChange={(e) => { const next = [...edit.education]; next[i] = { ...edu, year: e.target.value }; patchEdit({ education: next }); }} /></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <details className="card p-5 sm:p-6">
              <summary className="cursor-pointer text-sm font-bold text-ink">Extracted resume text</summary>
              <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-soft/60 p-4 text-xs leading-relaxed text-muted">{selected.rawText || 'No text available.'}</pre>
            </details>

            <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card/95 px-4 py-3 shadow-pop backdrop-blur">
              <p className="text-xs text-muted">{dirty ? 'You have unsaved changes.' : 'All changes saved.'}</p>
              <div className="flex items-center gap-2">
                <Link href="/matches" className="btn btn-ghost btn-sm">View matches</Link>
                <button type="button" onClick={save} disabled={saving || !dirty} className="btn btn-primary btn-sm">{saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save changes</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
    </div>
  );
}

function resumeCompareStats(r: ResumeJson) {
  const p = (r.parsedData ?? {}) as Partial<ParsedResume>;
  const skills = Array.isArray(p.skills) ? p.skills : [];
  const technical = Array.isArray(p.technicalSkills) ? p.technicalSkills : [];
  const professional = Array.isArray(p.professionalSkills) ? p.professionalSkills : [];
  const transferable = Array.isArray(p.transferableSkills) ? p.transferableSkills : [];
  const totalSkills = new Set([...skills, ...technical, ...professional, ...transferable].map((s) => String(s).toLowerCase().trim()).filter(Boolean)).size;
  return {
    totalSkills,
    technical: technical.length,
    professional: professional.length,
    transferable: transferable.length,
    experience: Array.isArray(p.experience) ? p.experience.length : 0,
    education: Array.isArray(p.education) ? p.education.length : 0,
    certifications: Array.isArray(p.certifications) ? p.certifications.length : 0,
    languages: Array.isArray(p.languages) ? p.languages.length : 0,
    years: typeof p.yearsExperience === 'number' && Number.isFinite(p.yearsExperience) ? p.yearsExperience : 0,
    educationLevel: p.highestEducation ?? 'UNKNOWN',
  };
}

function ResumeComparePanel({
  resumes,
  saving,
  onClose,
  onPromote,
  onOpen,
}: {
  resumes: ResumeJson[];
  saving: boolean;
  onClose: () => void;
  onPromote: (id: string) => void;
  onOpen: (r: ResumeJson) => void;
}) {
  const ordered = [...resumes].sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    if (b.atsScore !== a.atsScore) return b.atsScore - a.atsScore;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
  const maxAts = Math.max(0, ...resumes.map((r) => r.atsScore));
  const stats = new Map(ordered.map((r) => [r.id, resumeCompareStats(r)]));

  const rows: Array<{ label: string; render: (r: ResumeJson) => ReactNode }> = [
    {
      label: 'ATS score',
      render: (r) => {
        const tone = r.atsScore >= 80 ? 'bg-emerald-500' : r.atsScore >= 60 ? 'bg-blue-500' : r.atsScore >= 40 ? 'bg-amber-500' : 'bg-slate-400';
        return (
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-soft">
              <div className={cn('h-full rounded-full', tone)} style={{ width: `${Math.max(2, Math.min(100, r.atsScore))}%` }} />
            </div>
            <span className="font-display text-base font-extrabold tabular-nums text-ink">{r.atsScore}</span>
            <span className="text-[11px] text-muted">/ 100</span>
          </div>
        );
      },
    },
    {
      label: 'Source',
      render: (r) => (
        <span>
          {r.source === 'BUILDER' ? 'Built on JOBVANTA' : 'Uploaded file'}
          <span className="mt-0.5 block max-w-[180px] truncate text-[11px] text-muted" title={r.filename}>{r.filename}</span>
        </span>
      ),
    },
    { label: 'Years of experience', render: (r) => `${stats.get(r.id)?.years ?? 0} yr${(stats.get(r.id)?.years ?? 0) === 1 ? '' : 's'}` },
    { label: 'Highest education', render: (r) => EDUCATION_LABELS[stats.get(r.id)?.educationLevel ?? 'UNKNOWN'] ?? 'Not stated' },
    { label: 'Total skills', render: (r) => stats.get(r.id)?.totalSkills ?? 0 },
    { label: 'Technical skills', render: (r) => stats.get(r.id)?.technical ?? 0 },
    { label: 'Professional skills', render: (r) => stats.get(r.id)?.professional ?? 0 },
    { label: 'Transferable skills', render: (r) => stats.get(r.id)?.transferable ?? 0 },
    { label: 'Experience entries', render: (r) => stats.get(r.id)?.experience ?? 0 },
    { label: 'Education entries', render: (r) => stats.get(r.id)?.education ?? 0 },
    { label: 'Certifications', render: (r) => stats.get(r.id)?.certifications ?? 0 },
    { label: 'Languages', render: (r) => stats.get(r.id)?.languages ?? 0 },
    {
      label: 'Powers your profile',
      render: (r) =>
        r.isPrimary ? (
          <span className="font-semibold text-emerald-700 dark:text-emerald-300">Yes — primary resume</span>
        ) : (
          <span className="text-muted">No — save updates stay on this resume</span>
        ),
    },
    { label: 'Created', render: (r) => formatDate(r.createdAt) },
    { label: 'Updated', render: (r) => formatDate(r.updatedAt) },
    {
      label: 'Actions',
      render: (r) => (
        <div className="flex flex-col items-start gap-1.5">
          {!r.isPrimary && (
            <button type="button" onClick={() => onPromote(r.id)} disabled={saving} className="btn btn-secondary btn-sm whitespace-nowrap">
              <Star size={12} /> Make primary
            </button>
          )}
          <button type="button" onClick={() => onOpen(r)} className="btn btn-ghost btn-sm whitespace-nowrap">
            Open <ChevronRight size={12} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <section id="resume-compare" className="card p-5 sm:p-6" aria-label="Resume comparison">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand"><BarChart3 size={16} /></span>
            <h2 className="font-display text-base font-bold text-ink sm:text-lg">Compare resumes</h2>
          </div>
          <p className="mt-2 max-w-3xl text-xs leading-relaxed text-muted">
            Side-by-side view of every resume you keep. ATS scores are guidance estimated from resume content, not hiring predictions. Tailor a version for each role type, then choose the resume that best matches the job description when you apply.
          </p>
        </div>
        <button type="button" onClick={onClose} className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:bg-soft" aria-label="Close resume comparison">
          <X size={16} />
        </button>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-line">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line bg-soft/40">
              <th scope="col" className="sticky left-0 z-10 min-w-[140px] bg-card px-3 py-3 text-left align-bottom text-[11px] font-bold uppercase tracking-wide text-muted sm:bg-soft">
                Resume
              </th>
              {ordered.map((r) => (
                <th key={r.id} scope="col" className="min-w-[190px] px-3 py-3 text-left align-bottom">
                  <p className="line-clamp-2 font-display text-sm font-bold text-ink" title={r.name}>{r.name}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {r.isPrimary && (
                      <span className="badge bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"><Star size={10} fill="currentColor" /> Primary</span>
                    )}
                    {r.atsScore === maxAts && maxAts > 0 && (
                      <span className="badge bg-brand-soft text-brand"><Award size={10} /> Highest ATS</span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-line/70 last:border-0">
                <th scope="row" className="sticky left-0 z-10 whitespace-nowrap bg-card px-3 py-2.5 text-left text-xs font-semibold text-muted">
                  {row.label}
                </th>
                {ordered.map((r) => (
                  <td key={r.id} className="px-3 py-2.5 align-top text-xs text-ink">{row.render(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-muted">
        Ties for the highest ATS score are all marked. Keep in mind that your <strong className="font-semibold text-ink">primary</strong> resume controls your profile and match scores — edits to other resumes are saved but do not change your profile until you make that resume primary.
      </p>
    </section>
  );
}
