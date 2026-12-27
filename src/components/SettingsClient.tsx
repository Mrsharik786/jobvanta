'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell, BellRing, Check, Database, Download, Loader2, Lock, Mail, Save, ShieldCheck, Smartphone, Trash2, UserRound,
} from 'lucide-react';
import type { EmploymentType, PublicUser, Role } from '@/lib/types';
import { REMOTE_REGION_OPTIONS, REMOTE_TIMEZONE_OPTIONS } from '@/lib/remote-prefs';
import { EMPLOYMENT_TYPE_LABELS, cn, parseCommaList } from '@/lib/utils';
import { Alert, PageHeader } from './ui';

const TABS = [
  { id: 'profile', label: 'Profile & preferences', icon: UserRound },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'privacy', label: 'Privacy & account', icon: ShieldCheck },
] as const;

type TabId = (typeof TABS)[number]['id'];

const WORK_PREFS = [
  { value: 'ANY', label: 'Open to any' },
  { value: 'REMOTE', label: 'Remote' },
  { value: 'HYBRID', label: 'Hybrid' },
  { value: 'ONSITE', label: 'On-site' },
];

const EMPLOYMENT_TYPES: EmploymentType[] = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'FREELANCE', 'INTERNSHIP', 'APPRENTICESHIP', 'TEMPORARY', 'VOLUNTEER'];
const EDU_LEVELS = ['UNKNOWN', 'NONE', 'HIGH_SCHOOL', 'ASSOCIATE', 'BACHELOR', 'MASTER', 'DOCTORATE'];
const EDU_LABELS: Record<string, string> = { UNKNOWN: 'Prefer not to say', NONE: 'No formal education', HIGH_SCHOOL: 'High school / GED', ASSOCIATE: 'Associate degree', BACHELOR: 'Bachelor’s degree', MASTER: 'Master’s degree', DOCTORATE: 'Doctorate' };

function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-3">
      <span>
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span>}
      </span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cn('relative mt-0.5 h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors', checked ? 'bg-brand' : 'bg-line')}>
        <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-0.5')} />
      </button>
    </label>
  );
}

export function SettingsClient({ user }: { user: PublicUser }) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>('profile');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Profile form
  const p = user.profile;
  const [name, setName] = useState(user.name);
  const [headline, setHeadline] = useState(user.headline);
  const [location, setLocation] = useState(user.location || p.location);
  const [phone, setPhone] = useState(user.phone);
  const [summary, setSummary] = useState(p.summary);
  const [skills, setSkills] = useState(p.skills.join(', '));
  const [desiredTitle, setDesiredTitle] = useState(p.desiredTitle);
  const [years, setYears] = useState(String(p.yearsExperience ?? 0));
  const [highestEducation, setHighestEducation] = useState(p.highestEducation);
  const [desiredSalaryMin, setDesiredSalaryMin] = useState(p.desiredSalaryMin != null ? String(p.desiredSalaryMin) : '');
  const [currency, setCurrency] = useState(p.desiredSalaryCurrency || 'USD');
  const [period, setPeriod] = useState(p.desiredSalaryPeriod || 'YEAR');
  const [preferredLocations, setPreferredLocations] = useState(p.preferredLocations.join(', '));
  const [workPreference, setWorkPreference] = useState(p.workPreference);
  const [remoteOnly, setRemoteOnly] = useState(Boolean(p.remoteOnly));
  const [remoteRegion, setRemoteRegion] = useState(p.remoteRegion || '');
  const [remoteTimeZone, setRemoteTimeZone] = useState(p.remoteTimeZone || '');
  const [employmentTypes, setEmploymentTypes] = useState<EmploymentType[]>(p.employmentTypes);
  const [industries, setIndustries] = useState(p.industries.join(', '));
  const [certifications, setCertifications] = useState(p.certifications.join(', '));
  const [languages, setLanguages] = useState(p.languages.join(', '));
  const [openToWork, setOpenToWork] = useState(p.openToWork);
  const [searchable, setSearchable] = useState(p.searchable);
  const [resumeVisible, setResumeVisible] = useState(p.resumeVisibleToEmployers);

  // Notifications
  const n = user.settings.notifications;
  const [frequency, setFrequency] = useState(n.frequency);
  const [newMatches, setNewMatches] = useState(n.newMatches);
  const [savedSearchAlerts, setSavedSearchAlerts] = useState(n.savedSearches !== false);
  const [jobUpdates, setJobUpdates] = useState(n.jobUpdates);
  const [deadlines, setDeadlines] = useState(n.deadlines);
  const [interviews, setInterviews] = useState(n.interviews);
  const [messages, setMessages] = useState(n.messages);
  const [industryUpdates, setIndustryUpdates] = useState(n.industryUpdates);
  const [remoteDigest, setRemoteDigest] = useState(n.remoteDigest !== false);
  const [emailEnabled, setEmailEnabled] = useState(n.email);
  const [pushEnabled, setPushEnabled] = useState(n.push);
  const [testDigestBusy, setTestDigestBusy] = useState(false);
  const [testDigestMessage, setTestDigestMessage] = useState('');
  const [testDigestError, setTestDigestError] = useState('');

  // Privacy / push / deletion
  const [pushInfo, setPushInfo] = useState<{ configured: boolean; publicKey: string | null; subscriptions: number } | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (tab === 'privacy') {
      fetch('/api/push', { cache: 'no-store' }).then((r) => r.json()).then(setPushInfo).catch(() => setPushInfo(null));
    }
  }, [tab]);

  useEffect(() => {
    if (message) {
      const t = setTimeout(() => setMessage(''), 5000);
      return () => clearTimeout(t);
    }
  }, [message]);

  function flash(text: string) { setMessage(text); setError(''); setTab(tab); }
  function fail(e: unknown, fallback: string) { setError(e instanceof Error ? e.message : fallback); setMessage(''); }

  async function patchProfile(body: Record<string, unknown>, successMessage: string) {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not save your changes.');
      setMessage(successMessage);
      router.refresh();
    } catch (e) {
      fail(e, 'Could not save your changes.');
    } finally {
      setSaving(false);
    }
  }

  async function saveProfile() {
    if (name.trim().length < 2) { setError('Your name must be at least 2 characters.'); return; }
    await patchProfile({
      name: name.trim(), headline: headline.trim(), location: location.trim(), phone: phone.trim(),
      profile: {
        summary: summary.trim(), skills: parseCommaList(skills), desiredTitle: desiredTitle.trim(),
        yearsExperience: Math.max(0, Math.min(60, Number(years) || 0)), highestEducation,
        desiredSalaryMin: desiredSalaryMin && Number(desiredSalaryMin) > 0 ? Math.round(Number(desiredSalaryMin)) : null,
        desiredSalaryCurrency: currency, desiredSalaryPeriod: period,
        preferredLocations: parseCommaList(preferredLocations), workPreference, remoteOnly, remoteRegion, remoteTimeZone, employmentTypes,
        industries: parseCommaList(industries), certifications: parseCommaList(certifications), languages: parseCommaList(languages),
        openToWork, location: location.trim(),
      },
    }, 'Profile saved. Your matches will use these details.');
  }

  async function saveNotifications() {
    await patchProfile({ settings: { notifications: { frequency, newMatches, savedSearches: savedSearchAlerts, jobUpdates, deadlines, interviews, messages, industryUpdates, remoteDigest, email: emailEnabled, push: pushEnabled } } }, 'Notification preferences saved.');
  }

  async function savePrivacy() {
    await patchProfile({ profile: { openToWork, searchable, resumeVisibleToEmployers: resumeVisible } }, 'Privacy settings saved.');
  }

  async function sendTestDigest() {
    setTestDigestBusy(true);
    setTestDigestError('');
    setTestDigestMessage('');
    try {
      const res = await fetch('/api/nomad/digest/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not send the test digest.');
      const count = typeof data.jobs === 'number' ? data.jobs : 0;
      setTestDigestMessage(`Test digest sent to ${user.email} with ${count} real remote job${count === 1 ? '' : 's'}.`);
    } catch (e) {
      setTestDigestError(e instanceof Error ? e.message : 'Could not send the test digest.');
    } finally {
      setTestDigestBusy(false);
    }
  }

  function urlBase64ToUint8Array(base64: string) {
    const padding = '='.repeat((4 - (base64.length % 4)) % 4);
    const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = window.atob(b64);
    const output = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
    return output;
  }

  async function enablePush() {
    setPushBusy(true);
    setPushMsg('');
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('This browser does not support web push notifications.');
      if (!pushInfo?.configured || !pushInfo.publicKey) throw new Error('Push notifications are not configured on this server yet. In-app notifications still work.');
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('Permission was not granted. Enable notifications in your browser settings and try again.');
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(pushInfo.publicKey) }));
      const json = sub.toJSON();
      const res = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: json.endpoint, keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth } }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not save your push subscription.');
      setPushMsg('Push notifications are enabled on this browser.');
      setPushInfo((prev) => (prev ? { ...prev, subscriptions: prev.subscriptions + (existing ? 0 : 1) } : prev));
    } catch (e) {
      setPushMsg(e instanceof Error ? e.message : 'Could not enable push notifications.');
    } finally {
      setPushBusy(false);
    }
  }

  async function disablePush() {
    setPushBusy(true);
    setPushMsg('');
    try {
      let endpoint: string | undefined;
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        endpoint = sub?.endpoint;
        await sub?.unsubscribe().catch(() => null);
      }
      await fetch('/api/push', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint }) });
      setPushMsg('Push notifications are disabled on this browser.');
      setPushInfo((prev) => (prev ? { ...prev, subscriptions: Math.max(0, prev.subscriptions - 1) } : prev));
    } catch (e) {
      setPushMsg(e instanceof Error ? e.message : 'Could not disable push notifications.');
    } finally {
      setPushBusy(false);
    }
  }

  async function deleteAccount() {
    if (deleteText !== 'DELETE') { setDeleteError('Type DELETE exactly to confirm.'); return; }
    setDeleting(true);
    setDeleteError('');
    try {
      const res = await fetch('/api/account', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'DELETE' }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not delete your account.');
      window.location.href = '/';
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Could not delete your account.');
      setDeleting(false);
    }
  }

  return (
    <div>
      <PageHeader eyebrow="Account" title="Settings" description="Manage your profile, job preferences, notifications, visibility, and account data." />

      {message && <Alert tone="success" className="mb-4">{message}</Alert>}
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}

      <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} type="button" onClick={() => { setTab(t.id); setMessage(''); setError(''); setTestDigestMessage(''); setTestDigestError(''); }} className={cn('inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all', tab === t.id ? 'border-brand bg-brand text-white shadow-sm' : 'border-line bg-card text-muted hover:text-ink')}>
              <Icon size={16} /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'profile' && (
        <div className="space-y-5">
          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-base font-bold text-ink">Basic information</h2>
            <p className="mt-1 text-xs text-muted">Used on your profile and resume insights. Your email stays private.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div><label htmlFor="s-name" className="label">Full name</label><input id="s-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></div>
              <div><label htmlFor="s-headline" className="label">Professional headline</label><input id="s-headline" className="input" placeholder="e.g. Customer Support Specialist" value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={160} /></div>
              <div><label htmlFor="s-email" className="label">Email address</label><input id="s-email" className="input" value={user.email} disabled /><p className="hint">Email changes are not available in this version.</p></div>
              <div><label htmlFor="s-phone" className="label">Phone</label><input id="s-phone" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={60} autoComplete="tel" /></div>
              <div><label htmlFor="s-location" className="label">Location</label><input id="s-location" className="input" placeholder="City, State or City, Country" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={160} /></div>
              <div><label htmlFor="s-title" className="label">Desired job title</label><input id="s-title" className="input" placeholder="e.g. Operations Coordinator" value={desiredTitle} onChange={(e) => setDesiredTitle(e.target.value)} maxLength={160} /></div>
              <div className="sm:col-span-2"><label htmlFor="s-summary" className="label">Professional summary</label><textarea id="s-summary" className="textarea" maxLength={3000} value={summary} onChange={(e) => setSummary(e.target.value)} /></div>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-base font-bold text-ink">Skills & qualifications</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><label htmlFor="s-skills" className="label">Skills <span className="font-normal text-muted">(comma separated)</span></label><textarea id="s-skills" className="textarea min-h-[70px]" placeholder="Customer service, Excel, Python…" value={skills} onChange={(e) => setSkills(e.target.value)} /><p className="hint">{parseCommaList(skills).length} skill(s)</p></div>
              <div><label htmlFor="s-years" className="label">Years of experience</label><input id="s-years" type="number" min={0} max={60} step={0.5} className="input" value={years} onChange={(e) => setYears(e.target.value)} /></div>
              <div><label htmlFor="s-edu" className="label">Highest education</label><select id="s-edu" className="select" value={highestEducation} onChange={(e) => setHighestEducation(e.target.value as typeof highestEducation)}>{EDU_LEVELS.map((l) => <option key={l} value={l}>{EDU_LABELS[l]}</option>)}</select></div>
              <div><label htmlFor="s-certs" className="label">Certifications <span className="font-normal text-muted">(comma separated)</span></label><textarea id="s-certs" className="textarea min-h-[70px]" value={certifications} onChange={(e) => setCertifications(e.target.value)} /></div>
              <div><label htmlFor="s-langs" className="label">Languages <span className="font-normal text-muted">(comma separated)</span></label><textarea id="s-langs" className="textarea min-h-[70px]" value={languages} onChange={(e) => setLanguages(e.target.value)} /></div>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-base font-bold text-ink">Job preferences</h2>
            <p className="mt-1 text-xs text-muted">Used to rank and filter your matches. Leave flexible if you are open to options.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="s-work" className="label">Workplace preference</label>
                <select id="s-work" className="select" value={workPreference} onChange={(e) => setWorkPreference(e.target.value as typeof workPreference)}>{WORK_PREFS.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}</select>
              </div>
              <div>
                <label htmlFor="s-pref-loc" className="label">Preferred locations <span className="font-normal text-muted">(comma separated)</span></label>
                <input id="s-pref-loc" className="input" placeholder="Remote, New York, London" value={preferredLocations} onChange={(e) => setPreferredLocations(e.target.value)} />
              </div>
              <div className="sm:col-span-2 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/70 dark:bg-emerald-950/20">
                <p className="text-sm font-bold text-ink">Remote work preferences</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">Used in the Nomad Center and in your match scores. Remote eligibility labels come only from listing text, so some roles will say the region is not stated.</p>
                <div className="mt-2">
                  <Toggle checked={remoteOnly} onChange={setRemoteOnly} label="Remote-only roles" description="Rank remote roles higher and lower non-remote roles in your match scores." />
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="s-remote-region" className="label">Where can you work remotely?</label>
                    <select id="s-remote-region" className="select" value={remoteRegion} onChange={(e) => setRemoteRegion(e.target.value)}>
                      {REMOTE_REGION_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="s-remote-tz" className="label">Your time zone</label>
                    <select id="s-remote-tz" className="select" value={remoteTimeZone} onChange={(e) => setRemoteTimeZone(e.target.value)}>
                      {REMOTE_TIMEZONE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              <div>
                <label htmlFor="s-salary" className="label">Minimum desired pay</label>
                <div className="flex gap-2">
                  <input id="s-salary" type="number" min={0} step={1000} className="input" placeholder="e.g. 55000" value={desiredSalaryMin} onChange={(e) => setDesiredSalaryMin(e.target.value)} />
                  <select aria-label="Currency" className="select w-24" value={currency} onChange={(e) => setCurrency(e.target.value)}>{['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR'].map((c) => <option key={c} value={c}>{c}</option>)}</select>
                  <select aria-label="Pay period" className="select w-28" value={period} onChange={(e) => setPeriod(e.target.value as typeof period)}><option value="YEAR">per year</option><option value="HOUR">per hour</option></select>
                </div>
              </div>
              <div>
                <label htmlFor="s-industries" className="label">Industries of interest <span className="font-normal text-muted">(comma separated)</span></label>
                <input id="s-industries" className="input" placeholder="Healthcare, Technology, Education" value={industries} onChange={(e) => setIndustries(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <p className="label">Employment types</p>
                <div className="flex flex-wrap gap-2">
                  {EMPLOYMENT_TYPES.map((t) => {
                    const on = employmentTypes.includes(t);
                    return (
                      <button key={t} type="button" onClick={() => setEmploymentTypes((prev) => on ? prev.filter((x) => x !== t) : [...prev, t])} className={cn('chip', on && 'chip-active')} aria-pressed={on}>
                        {on && <Check size={12} />} {EMPLOYMENT_TYPE_LABELS[t]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          <div className="flex justify-end">
            <button type="button" onClick={saveProfile} disabled={saving} className="btn btn-primary">{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save profile</button>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-5">
          <section className="card p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><BellRing size={18} /></span>
              <div>
                <h2 className="font-display text-base font-bold text-ink">Notification frequency</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">Choose how often JOBVANTA sends job alerts. In-app notifications always appear in the bell menu.</p>
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              {[
                { v: 'INSTANT', label: 'Instant', hint: 'As soon as something matches' },
                { v: 'DAILY', label: 'Daily digest', hint: 'One summary each day' },
                { v: 'WEEKLY', label: 'Weekly digest', hint: 'One summary each week' },
              ].map((o) => (
                <button key={o.v} type="button" onClick={() => setFrequency(o.v as typeof frequency)} className={cn('cursor-pointer rounded-2xl border p-4 text-left transition-all', frequency === o.v ? 'border-brand bg-brand-soft ring-2 ring-[var(--ring)]' : 'border-line bg-card hover:border-brand/30')}>
                  <p className="text-sm font-bold text-ink">{o.label}</p>
                  <p className="mt-0.5 text-xs text-muted">{o.hint}</p>
                </button>
              ))}
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-base font-bold text-ink">What to notify me about</h2>
            <div className="mt-2 divide-y divide-line">
              <Toggle checked={newMatches} onChange={setNewMatches} label="New job matches" description="When new listings fit your profile well." />
              <Toggle checked={savedSearchAlerts} onChange={setSavedSearchAlerts} label="Saved search alerts" description="When newly discovered jobs match a search you saved." />
              <Toggle checked={remoteDigest} onChange={setRemoteDigest} label="Weekly remote digest" description="A weekly email of new remote jobs that match your remote alerts. It needs email notifications turned on." />
              <Toggle checked={jobUpdates} onChange={setJobUpdates} label="Saved job updates" description="When a saved or applied-to listing changes or closes." />
              <Toggle checked={deadlines} onChange={setDeadlines} label="Application reminders" description="Follow-up reminders and approaching interview dates." />
              <Toggle checked={interviews} onChange={setInterviews} label="Interview reminders" description="Nudges before scheduled interviews." />
              <Toggle checked={messages} onChange={setMessages} label="Employer messages" description="When an employer contacts you about a role." />
              <Toggle checked={industryUpdates} onChange={setIndustryUpdates} label="Industry updates" description="Occasional career tips and platform updates." />
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-base font-bold text-ink">Delivery channels</h2>
            <div className="mt-2 divide-y divide-line">
              <Toggle checked={emailEnabled} onChange={setEmailEnabled} label="Email notifications" description={pushInfo === null ? 'Email alerts when email delivery is configured on the server.' : 'Email alerts when email delivery is configured on the server.'} />
              <Toggle checked={pushEnabled} onChange={setPushEnabled} label="Browser push notifications" description="Only works on browsers where you have enabled push in Privacy & account." />
            </div>
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-soft p-3 text-xs leading-relaxed text-muted"><Mail size={14} className="mt-0.5 shrink-0" /> Email and push are optional integrations. If the server has no email or push key configured, in-app notifications still work.</p>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-base font-bold text-ink">Test the weekly digest</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">Send a test copy of the weekly remote digest to <span className="font-semibold text-ink">{user.email}</span>. It shows the real email format with current remote listings. Email delivery needs RESEND_API_KEY and EMAIL_FROM on the server.</p>
            {testDigestMessage && <Alert tone="success" className="mt-4">{testDigestMessage}</Alert>}
            {testDigestError && <Alert tone="error" className="mt-4">{testDigestError}</Alert>}
            <div className="mt-4">
              <button type="button" onClick={sendTestDigest} disabled={testDigestBusy} className="btn btn-secondary btn-sm">{testDigestBusy ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />} Send me a test digest</button>
            </div>
          </section>

          <div className="flex justify-end">
            <button type="button" onClick={saveNotifications} disabled={saving} className="btn btn-primary">{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save notification settings</button>
          </div>
        </div>
      )}

      {tab === 'privacy' && (
        <div className="space-y-5">
          <section className="card p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300"><Lock size={18} /></span>
              <div>
                <h2 className="font-display text-base font-bold text-ink">Visibility to employers</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">You control whether employers can find you. Being searchable is strictly opt-in, and contact messages are always delivered through JOBVANTA.</p>
              </div>
            </div>
            <div className="mt-4 divide-y divide-line rounded-2xl border border-line px-4">
              <Toggle checked={openToWork} onChange={setOpenToWork} label="Open to work" description="Shows employers you are interested in opportunities. Required for candidate search." />
              <Toggle checked={searchable} onChange={setSearchable} label="Appear in employer candidate search" description="Employers on JOBVANTA can find your headline, skills, experience, education, and location. Your email address and resume files are never shown in search." />
              <Toggle checked={resumeVisible} onChange={setResumeVisible} label="Share my resume profile with employers I apply to" description="When you apply to a JOBVANTA-hosted job, the employer can review your resume profile (skills and history). Your phone and email are shared only if you include them in your application." />
            </div>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={savePrivacy} disabled={saving} className="btn btn-primary">{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save privacy settings</button>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><Smartphone size={18} /></span>
              <div>
                <h2 className="font-display text-base font-bold text-ink">Browser push notifications</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">Get alerts in this browser when matches, reminders, or employer messages arrive. You can turn push off at any time.</p>
              </div>
            </div>
            {pushMsg && <Alert tone={pushMsg.includes('enabled') || pushMsg.includes('disabled') ? 'success' : 'warning'} className="mt-4">{pushMsg}</Alert>}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" onClick={enablePush} disabled={pushBusy} className="btn btn-secondary btn-sm">{pushBusy ? <Loader2 size={14} className="animate-spin" /> : <BellRing size={14} />} Enable push on this browser</button>
              <button type="button" onClick={disablePush} disabled={pushBusy} className="btn btn-ghost btn-sm">Disable push</button>
              {pushInfo && <span className="text-xs text-muted">{pushInfo.configured ? `${pushInfo.subscriptions} subscription(s) saved` : 'Server push key not configured (optional)'}</span>}
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><Database size={18} /></span>
              <div>
                <h2 className="font-display text-base font-bold text-ink">Your data</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">Download a copy of your JOBVANTA data, or permanently delete your account and all related resumes, applications, and files.</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href="/api/profile/export" className="btn btn-secondary btn-sm" download><Download size={14} /> Export my data (JSON)</a>
            </div>
          </section>

          <section className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 dark:border-rose-900/70 dark:bg-rose-950/20 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-rose-800 dark:text-rose-200">Delete account</h2>
                <p className="mt-1 max-w-xl text-xs leading-relaxed text-rose-700/80 dark:text-rose-300/80">This permanently removes your profile, resumes, uploaded files, saved jobs, and application tracker. Employer accounts also remove their company profile and job listings. This cannot be undone.</p>
              </div>
              <button type="button" onClick={() => { setDeleteOpen(true); setDeleteText(''); setDeleteError(''); }} className="btn btn-danger shrink-0"><Trash2 size={15} /> Delete account</button>
            </div>
          </section>
        </div>
      )}

      {deleteOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Delete account">
          <div className="modal-panel max-w-md">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-ink">Delete your account?</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">All of your JOBVANTA data will be permanently removed, including resumes, uploaded files, saved jobs, applications, and notifications. This action cannot be undone.</p>
            {deleteError && <Alert tone="error" className="mt-4">{deleteError}</Alert>}
            <label htmlFor="delete-confirm" className="label mt-4">Type <span className="font-mono text-rose-600">DELETE</span> to confirm</label>
            <input id="delete-confirm" className="input" value={deleteText} onChange={(e) => setDeleteText(e.target.value)} placeholder="DELETE" autoComplete="off" />
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteOpen(false)} className="btn btn-secondary">Cancel</button>
              <button type="button" onClick={deleteAccount} disabled={deleting || deleteText !== 'DELETE'} className="btn btn-danger">{deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} Permanently delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
