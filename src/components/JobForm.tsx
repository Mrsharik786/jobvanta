'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, Save, Send } from 'lucide-react';
import { EMPLOYMENT_TYPE_LABELS, parseCommaList } from '@/lib/utils';
import { Alert } from './ui';

export interface EmployerJobInputJson {
  id: string;
  title: string;
  description: string;
  location: string;
  workplaceType: string;
  employmentType: string;
  experienceLevel: string;
  educationRequirement: string;
  minYears: number;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  skillsRequired: string[];
  skillsPreferred: string[];
  requirements: string[];
  benefits: string[];
  industry: string;
  category: string;
  expiresAt: string | null;
  status: string;
}

const WORKPLACE = [{ v: 'ONSITE', l: 'On-site' }, { v: 'HYBRID', l: 'Hybrid' }, { v: 'REMOTE', l: 'Remote' }];
const TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'FREELANCE', 'INTERNSHIP', 'APPRENTICESHIP', 'TEMPORARY', 'VOLUNTEER', 'OTHER'];
const LEVELS = [{ v: 'ENTRY', l: 'Entry level' }, { v: 'MID', l: 'Mid level' }, { v: 'SENIOR', l: 'Senior' }, { v: 'LEAD', l: 'Lead' }, { v: 'EXECUTIVE', l: 'Executive' }, { v: 'INTERNSHIP', l: 'Internship' }, { v: 'APPRENTICESHIP', l: 'Apprenticeship' }, { v: 'UNKNOWN', l: 'Not specified' }];
const EDUCATION = [{ v: 'UNKNOWN', l: 'No requirement stated' }, { v: 'NONE', l: 'No formal education' }, { v: 'HIGH_SCHOOL', l: 'High school / GED' }, { v: 'ASSOCIATE', l: 'Associate degree' }, { v: 'BACHELOR', l: 'Bachelor’s degree' }, { v: 'MASTER', l: 'Master’s degree' }, { v: 'DOCTORATE', l: 'Doctorate' }];

export function JobForm({ initialJob }: { initialJob?: EmployerJobInputJson }) {
  const router = useRouter();
  const editing = Boolean(initialJob);
  const [title, setTitle] = useState(initialJob?.title ?? '');
  const [description, setDescription] = useState(initialJob?.description ?? '');
  const [location, setLocation] = useState(initialJob?.location ?? '');
  const [workplaceType, setWorkplaceType] = useState(initialJob?.workplaceType ?? 'ONSITE');
  const [employmentType, setEmploymentType] = useState(initialJob?.employmentType ?? 'FULL_TIME');
  const [experienceLevel, setExperienceLevel] = useState(initialJob?.experienceLevel ?? 'MID');
  const [educationRequirement, setEducationRequirement] = useState(initialJob?.educationRequirement ?? 'UNKNOWN');
  const [minYears, setMinYears] = useState(String(initialJob?.minYears ?? 0));
  const [salaryMin, setSalaryMin] = useState(initialJob?.salaryMin != null ? String(initialJob.salaryMin) : '');
  const [salaryMax, setSalaryMax] = useState(initialJob?.salaryMax != null ? String(initialJob.salaryMax) : '');
  const [salaryCurrency, setSalaryCurrency] = useState(initialJob?.salaryCurrency ?? 'USD');
  const [salaryPeriod, setSalaryPeriod] = useState(initialJob?.salaryPeriod ?? 'YEAR');
  const [skillsRequired, setSkillsRequired] = useState((initialJob?.skillsRequired ?? []).join(', '));
  const [skillsPreferred, setSkillsPreferred] = useState((initialJob?.skillsPreferred ?? []).join(', '));
  const [requirements, setRequirements] = useState((initialJob?.requirements ?? []).join('\n'));
  const [benefits, setBenefits] = useState((initialJob?.benefits ?? []).join('\n'));
  const [industry, setIndustry] = useState(initialJob?.industry ?? '');
  const [category, setCategory] = useState(initialJob?.category ?? '');
  const [expiresAt, setExpiresAt] = useState(initialJob?.expiresAt ? initialJob.expiresAt.slice(0, 10) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const min = salaryMin && Number(salaryMin) > 0 ? Math.round(Number(salaryMin)) : null;
    const max = salaryMax && Number(salaryMax) > 0 ? Math.round(Number(salaryMax)) : null;
    if (min != null && max != null && max < min) { setError('Maximum salary must be greater than or equal to minimum salary.'); return; }
    if (title.trim().length < 2) { setError('Enter a job title.'); return; }
    if (location.trim().length < 2) { setError('Enter a location. For remote roles, you can use "Remote" or a country.'); return; }
    if (description.trim().length < 30) { setError('Write at least 30 characters in the job description.'); return; }
    setBusy(true);
    try {
      const payload = {
        title: title.trim(), description: description.trim(), location: location.trim(), workplaceType, employmentType, experienceLevel, educationRequirement,
        minYears: Math.max(0, Math.min(40, Math.round(Number(minYears) || 0))),
        salaryMin: min, salaryMax: max, salaryCurrency: salaryCurrency.toUpperCase(), salaryPeriod,
        skillsRequired: parseCommaList(skillsRequired), skillsPreferred: parseCommaList(skillsPreferred),
        requirements: requirements.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 20),
        benefits: benefits.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 20),
        industry: industry.trim(), category: category.trim(),
        expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59`).toISOString() : null,
      };
      const res = await fetch(editing ? `/api/employer/jobs/${initialJob!.id}` : '/api/employer/jobs', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not save this job listing.');
      router.push('/employer/jobs');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this job listing.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link href="/employer/jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} /> Back to job listings</Link>
        <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{editing ? 'Edit job listing' : 'Post a new job'}</h1>
        <p className="mt-1.5 text-sm text-muted">{editing ? 'Changes go live immediately and may notify candidates who saved this job. Saving a removed listing is not possible; create a new one instead.' : 'Your listing goes live in JOBVANTA search immediately and can receive applications from registered candidates.'}</p>
      </div>

      {editing && initialJob?.status !== 'ACTIVE' && initialJob?.status !== 'REMOVED' && <Alert tone="warning">This listing is currently {initialJob?.status.toLowerCase()}. Saving will reactivate it.</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <section className="card p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-ink">The basics</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><label htmlFor="jf-title" className="label">Job title *</label><input id="jf-title" className="input" maxLength={160} placeholder="e.g. Customer Support Specialist" value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
          <div><label htmlFor="jf-location" className="label">Location *</label><input id="jf-location" className="input" maxLength={160} placeholder="City, State or Country" value={location} onChange={(e) => setLocation(e.target.value)} required /></div>
          <div><label htmlFor="jf-workplace" className="label">Workplace type</label><select id="jf-workplace" className="select" value={workplaceType} onChange={(e) => setWorkplaceType(e.target.value)}>{WORKPLACE.map((w) => <option key={w.v} value={w.v}>{w.l}</option>)}</select></div>
          <div><label htmlFor="jf-type" className="label">Employment type</label><select id="jf-type" className="select" value={employmentType} onChange={(e) => setEmploymentType(e.target.value)}>{TYPES.map((t) => <option key={t} value={t}>{EMPLOYMENT_TYPE_LABELS[t] ?? t}</option>)}</select></div>
          <div><label htmlFor="jf-level" className="label">Experience level</label><select id="jf-level" className="select" value={experienceLevel} onChange={(e) => setExperienceLevel(e.target.value)}>{LEVELS.map((l) => <option key={l.v} value={l.v}>{l.l}</option>)}</select></div>
          <div><label htmlFor="jf-edu" className="label">Education requirement</label><select id="jf-edu" className="select" value={educationRequirement} onChange={(e) => setEducationRequirement(e.target.value)}>{EDUCATION.map((l) => <option key={l.v} value={l.v}>{l.l}</option>)}</select></div>
          <div><label htmlFor="jf-years" className="label">Minimum years of experience</label><input id="jf-years" type="number" min={0} max={40} step={1} className="input" value={minYears} onChange={(e) => setMinYears(e.target.value)} /></div>
          <div><label htmlFor="jf-industry" className="label">Industry</label><input id="jf-industry" className="input" maxLength={100} placeholder="e.g. Healthcare, Technology" value={industry} onChange={(e) => setIndustry(e.target.value)} /></div>
          <div><label htmlFor="jf-category" className="label">Category <span className="font-normal text-muted">(optional)</span></label><input id="jf-category" className="input" maxLength={100} placeholder="Defaults to industry" value={category} onChange={(e) => setCategory(e.target.value)} /></div>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-ink">Description</h2>
        <div className="mt-4">
          <label htmlFor="jf-desc" className="label">What will this person do? * <span className="font-normal text-muted">(min. 30 characters)</span></label>
          <textarea id="jf-desc" className="textarea min-h-[200px]" maxLength={20000} placeholder="Describe the role, the team, day-to-day responsibilities, and what success looks like." value={description} onChange={(e) => setDescription(e.target.value)} required />
          <p className="hint">{description.length.toLocaleString()} / 20,000 characters</p>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-ink">Pay & closing date</h2>
        <p className="mt-1 text-xs text-muted">Listed pay helps candidates self-qualify and makes your listing eligible for salary filters. Leave blank if you prefer not to state it.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><label htmlFor="jf-smin" className="label">Minimum pay</label><input id="jf-smin" type="number" min={0} step={500} className="input" placeholder="e.g. 50000" value={salaryMin} onChange={(e) => setSalaryMin(e.target.value)} /></div>
          <div><label htmlFor="jf-smax" className="label">Maximum pay</label><input id="jf-smax" type="number" min={0} step={500} className="input" placeholder="e.g. 65000" value={salaryMax} onChange={(e) => setSalaryMax(e.target.value)} /></div>
          <div><label htmlFor="jf-cur" className="label">Currency</label><select id="jf-cur" className="select" value={salaryCurrency} onChange={(e) => setSalaryCurrency(e.target.value)}>{['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR'].map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
          <div><label htmlFor="jf-period" className="label">Period</label><select id="jf-period" className="select" value={salaryPeriod} onChange={(e) => setSalaryPeriod(e.target.value)}><option value="YEAR">Per year</option><option value="HOUR">Per hour</option><option value="MONTH">Per month</option></select></div>
          <div className="sm:col-span-2"><label htmlFor="jf-exp" className="label">Applications close on <span className="font-normal text-muted">(optional)</span></label><input id="jf-exp" type="date" className="input" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} /></div>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-ink">Skills & requirements</h2>
        <p className="mt-1 text-xs text-muted">Required skills drive match scores. Be specific and honest — overly long lists lower your applicant quality.</p>
        <div className="mt-4 grid gap-4">
          <div><label htmlFor="jf-req-skills" className="label">Required skills <span className="font-normal text-muted">(comma separated)</span></label><textarea id="jf-req-skills" className="textarea min-h-[70px]" placeholder="Customer service, Microsoft Excel, Written communication" value={skillsRequired} onChange={(e) => setSkillsRequired(e.target.value)} /></div>
          <div><label htmlFor="jf-pref-skills" className="label">Preferred skills <span className="font-normal text-muted">(comma separated)</span></label><textarea id="jf-pref-skills" className="textarea min-h-[70px]" placeholder="Salesforce, Spanish" value={skillsPreferred} onChange={(e) => setSkillsPreferred(e.target.value)} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="jf-reqs" className="label">Requirements <span className="font-normal text-muted">(one per line)</span></label><textarea id="jf-reqs" className="textarea" placeholder={'High school diploma or equivalent\n1+ year of customer-facing experience'} value={requirements} onChange={(e) => setRequirements(e.target.value)} /></div>
            <div><label htmlFor="jf-benefits" className="label">Benefits & perks <span className="font-normal text-muted">(one per line)</span></label><textarea id="jf-benefits" className="textarea" placeholder={'Health insurance\nPaid time off\nRemote work stipend'} value={benefits} onChange={(e) => setBenefits(e.target.value)} /></div>
          </div>
        </div>
      </section>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card/95 px-4 py-3 shadow-pop backdrop-blur">
        <p className="text-xs text-muted">Listings must be truthful and follow fair hiring practices.</p>
        <div className="flex items-center gap-2">
          <Link href="/employer/jobs" className="btn btn-secondary btn-sm">Cancel</Link>
          <button type="submit" disabled={busy} className="btn btn-primary">{busy ? <Loader2 size={15} className="animate-spin" /> : editing ? <Save size={15} /> : <Send size={15} />} {busy ? 'Saving…' : editing ? 'Save changes' : 'Publish job'}</button>
        </div>
      </div>
    </form>
  );
}
