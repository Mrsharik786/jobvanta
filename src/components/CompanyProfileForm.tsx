'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BadgeCheck, Building2, Clock, ImageUp, Loader2, Save, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { Alert, CompanyAvatar } from './ui';

export interface CompanyProfileJson {
  id: string;
  name: string;
  slug: string;
  website: string;
  industry: string;
  size: string;
  description: string;
  location: string;
  verificationStatus: string;
  verificationNote: string | null;
  logoUrl: string | null;
}

export function CompanyProfileForm({ initialCompany }: { initialCompany: CompanyProfileJson }) {
  const router = useRouter();
  const [company, setCompany] = useState(initialCompany);
  const [name, setName] = useState(initialCompany.name);
  const [website, setWebsite] = useState(initialCompany.website);
  const [industry, setIndustry] = useState(initialCompany.industry);
  const [size, setSize] = useState(initialCompany.size);
  const [description, setDescription] = useState(initialCompany.description);
  const [location, setLocation] = useState(initialCompany.location);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState('');
  const [note, setNote] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');
  const [verifyError, setVerifyError] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true); setError(''); setSavedMsg('');
    if (name.trim().length < 2) { setError('Enter a company name.'); setSaving(false); return; }
    if (website.trim() && !/^https?:\/\//i.test(website.trim())) { setError('Website must start with http:// or https://'); setSaving(false); return; }
    try {
      const res = await fetch('/api/employer/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim(), website: website.trim(), industry: industry.trim(), size: size.trim(), description: description.trim(), location: location.trim() }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not save your company profile.');
      setCompany((c) => ({ ...c, ...data.company, logoUrl: data.company.logoUrl ?? c.logoUrl }));
      setSavedMsg('Company profile saved. Job listings use your updated company name.');
      router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save your company profile.'); }
    finally { setSaving(false); }
  }

  async function uploadLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError('');
    if (file.size > 2 * 1024 * 1024) { setLogoError('Logos must be 2 MB or smaller.'); return; }
    setLogoBusy(true);
    try {
      const fd = new FormData(); fd.set('logo', file);
      const res = await fetch('/api/employer/logo', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not upload your logo.');
      setCompany((c) => ({ ...c, logoUrl: `${data.logoUrl}${String(data.logoUrl).includes('?') ? '&' : '?'}v=${Date.now()}` }));
      router.refresh();
    } catch (err) { setLogoError(err instanceof Error ? err.message : 'Could not upload your logo.'); }
    finally { setLogoBusy(false); }
  }

  async function removeLogo() {
    if (!window.confirm('Remove your company logo?')) return;
    setLogoBusy(true); setLogoError('');
    try {
      const res = await fetch('/api/employer/logo', { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not remove your logo.');
      setCompany((c) => ({ ...c, logoUrl: null }));
      router.refresh();
    } catch (err) { setLogoError(err instanceof Error ? err.message : 'Could not remove your logo.'); }
    finally { setLogoBusy(false); }
  }

  async function requestVerification(e: React.FormEvent) {
    e.preventDefault();
    setVerifyBusy(true); setVerifyError(''); setVerifyMsg('');
    try {
      const res = await fetch('/api/employer/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not submit your verification request.');
      setCompany((c) => ({ ...c, verificationStatus: data.company?.verificationStatus ?? 'PENDING', verificationNote: data.company?.verificationNote ?? note }));
      setVerifyMsg(data.company?.verificationStatus === 'VERIFIED' ? 'Your company is already verified.' : 'Verification request submitted. A JOBVANTA admin will review your company profile.');
      router.refresh();
    } catch (err) { setVerifyError(err instanceof Error ? err.message : 'Could not submit your verification request.'); }
    finally { setVerifyBusy(false); }
  }

  const status = company.verificationStatus;
  const verified = status === 'VERIFIED';

  return (
    <div className="mx-auto grid max-w-6xl gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-5">
        {error && <Alert tone="error">{error}</Alert>}
        {savedMsg && <Alert tone="success">{savedMsg}</Alert>}

        <form onSubmit={save} className="card p-5 sm:p-6">
          <h2 className="font-display text-base font-bold text-ink">Company details</h2>
          <p className="mt-1 text-xs text-muted">Shown on your job listings and company page. Keep it accurate and professional.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><label htmlFor="cp-name" className="label">Company name *</label><input id="cp-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} required /></div>
            <div><label htmlFor="cp-website" className="label">Website</label><input id="cp-website" className="input" maxLength={300} placeholder="https://example.com" value={website} onChange={(e) => setWebsite(e.target.value)} /></div>
            <div><label htmlFor="cp-industry" className="label">Industry</label><input id="cp-industry" className="input" maxLength={100} placeholder="e.g. Retail, Software, Healthcare" value={industry} onChange={(e) => setIndustry(e.target.value)} /></div>
            <div><label htmlFor="cp-size" className="label">Company size</label><input id="cp-size" className="input" maxLength={60} placeholder="e.g. 11–50 employees" value={size} onChange={(e) => setSize(e.target.value)} /></div>
            <div><label htmlFor="cp-location" className="label">Headquarters location</label><input id="cp-location" className="input" maxLength={160} placeholder="City, State or Country" value={location} onChange={(e) => setLocation(e.target.value)} /></div>
            <div className="sm:col-span-2"><label htmlFor="cp-desc" className="label">About the company</label><textarea id="cp-desc" className="textarea min-h-[140px]" maxLength={5000} placeholder="What does your company do? What is it like to work there?" value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          </div>
          <div className="mt-5 flex justify-end"><button type="submit" disabled={saving} className="btn btn-primary">{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save company profile</button></div>
        </form>

        <section className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-ink">Company logo</h2>
              <p className="mt-1 text-xs text-muted">PNG, JPG, or WebP, up to 2 MB. Shown on your listings, candidate job cards, and company profile.</p>
            </div>
            <CompanyAvatar name={company.name} logoUrl={company.logoUrl} size="lg" />
          </div>
          {logoError && <Alert tone="error" className="mt-4">{logoError}</Alert>}
          <div className="mt-4 flex flex-wrap gap-2">
            <label className="btn btn-secondary btn-sm cursor-pointer"><Upload size={14} /> {logoBusy ? 'Uploading…' : company.logoUrl ? 'Replace logo' : 'Upload logo'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={uploadLogo} disabled={logoBusy} /></label>
            {company.logoUrl && <button type="button" onClick={removeLogo} disabled={logoBusy} className="btn btn-ghost btn-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"><Trash2 size={14} /> Remove logo</button>}
          </div>
        </section>
      </div>

      <aside className="space-y-5">
        <section id="verification" className="card scroll-mt-24 p-5">
          <div className="mb-3 flex items-center gap-2.5">
            <span className={`grid h-10 w-10 place-items-center rounded-xl ${verified ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-brand-soft text-brand'}`}>{verified ? <BadgeCheck size={19} /> : status === 'PENDING' ? <Clock size={19} /> : <ShieldCheck size={19} />}</span>
            <div>
              <h2 className="font-display text-sm font-bold text-ink">Employer verification</h2>
              <p className="text-xs text-muted">{verified ? 'Verified employer' : status === 'PENDING' ? 'Pending admin review' : status === 'REJECTED' ? 'Not approved — see note' : 'Not verified yet'}</p>
            </div>
          </div>
          {verified && <p className="text-xs leading-relaxed text-muted">A JOBVANTA administrator reviewed and verified your company. Verified employers show a badge on their listings.</p>}
          {status === 'PENDING' && !verifyMsg && <p className="text-xs leading-relaxed text-muted">Your request is with the JOBVANTA team. You will get a notification when it is reviewed. You can add an updated note below.</p>}
          {status === 'REJECTED' && company.verificationNote && <Alert tone="warning" className="mb-3">Admin note: {company.verificationNote}</Alert>}
          {verifyError && <Alert tone="error" className="mb-3">{verifyError}</Alert>}
          {verifyMsg && <Alert tone="success" className="mb-3">{verifyMsg}</Alert>}
          {!verified && (
            <form onSubmit={requestVerification} className="space-y-3">
              <div>
                <label htmlFor="cp-note" className="label text-xs">Verification note</label>
                <textarea id="cp-note" className="textarea min-h-[90px] text-sm" maxLength={1000} placeholder="Add your official website, business registration details, or a contact at your company email domain." value={note} onChange={(e) => setNote(e.target.value)} />
                <p className="hint">Verification is manual and does not cost anything. Adding your website helps the review.</p>
              </div>
              <button type="submit" disabled={verifyBusy} className="btn btn-primary btn-sm w-full">{verifyBusy ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} {status === 'PENDING' ? 'Update verification request' : 'Request verification'}</button>
            </form>
          )}
        </section>

        <div className="card p-5">
          <h3 className="flex items-center gap-2 font-display text-sm font-bold text-ink"><Building2 size={15} className="text-brand" /> Company page preview</h3>
          <div className="mt-3 rounded-xl border border-line bg-soft/40 p-4">
            <div className="flex items-center gap-2.5"><CompanyAvatar name={name || company.name} logoUrl={company.logoUrl} size="sm" /><div className="min-w-0"><p className="truncate text-sm font-bold text-ink">{name || company.name}</p><p className="truncate text-[11px] text-muted">{industry || 'Industry not set'}{location ? ` · ${location}` : ''}</p></div></div>
            {description && <p className="mt-2.5 text-[11px] leading-relaxed text-muted line-clamp-4">{description}</p>}
            {website && <p className="mt-2 truncate text-[11px] font-semibold text-brand">{website}</p>}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="flex items-center gap-2 font-display text-sm font-bold text-ink"><ImageUp size={15} className="text-brand" /> Tips for a strong profile</h3>
          <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-muted">
            <li>• Use your official website and a real company name.</li>
            <li>• Describe your mission, customers, and working culture.</li>
            <li>• Add a clear logo so candidates recognize you.</li>
            <li>• Request verification after completing your details.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
