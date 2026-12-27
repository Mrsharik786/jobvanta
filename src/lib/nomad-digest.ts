import crypto from 'node:crypto';
import { and, desc, eq, gte, inArray, or } from 'drizzle-orm';
import { getDb } from '@/db';
import { companyFollows, jobs, platformSettings, savedSearches, users } from '@/db/schema';
import { isEmailConfigured, sendEmail, sendEmailResult, type EmailFailure } from '@/lib/email';
import { emailAllowedBySettings, normalizeProfile, normalizeSettings } from '@/lib/schemas';
import { companyKey } from './company';
import { buildWhere } from '@/lib/jobs/search';
import { normalizeSavedSearchParams, savedSearchToSearchParams, type SavedSearchFilters } from '@/lib/saved-searches';
import { REMOTE_SCOPE_LABELS } from '@/lib/remote-prefs';
import { formatSalary } from '@/lib/utils';
import type { RemoteScope } from '@/lib/types';

const DIGEST_KEY = 'nomad.weeklyDigest';
const WEEK_MS = 7 * 86400000;
const MIN_GAP_MS = 6.5 * 86400000;
const UNSUBSCRIBE_FALLBACK_SECRET = 'jobvanta-remote-digest';

export interface WeeklyDigestJob {
  id: string;
  title: string;
  companyName: string;
  location: string;
  remoteScope: RemoteScope;
  sourceName: string;
  discoveredAt: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  salaryPeriod?: string | null;
  salaryRaw?: string | null;
}

export interface WeeklyDigestCompany {
  name: string;
  count: number;
}

export interface WeeklyDigestInput {
  userName: string;
  jobs: WeeklyDigestJob[];
  appUrl: string;
  topCompanies?: WeeklyDigestCompany[];
  unsubscribeUrl?: string;
  /** Test email asked for in Settings: same format, marked as a test. */
  test?: boolean;
  /** Test email that used current remote jobs because no alert matches were found. */
  fallbackJobs?: boolean;
}

export interface WeeklyDigestEmail {
  subject: string;
  text: string;
  html: string;
}

export interface WeeklyRemoteDigestResult {
  sent: number;
  recipients: number;
  skipped: string | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function digestSecret(): string {
  return process.env.AUTH_SECRET || process.env.CRON_SECRET || UNSUBSCRIBE_FALLBACK_SECRET;
}

/** Signed one-click unsubscribe token for the weekly remote digest. */
export function createDigestUnsubscribeToken(userId: string): string {
  const signature = crypto.createHmac('sha256', digestSecret()).update(userId).digest('base64url');
  return `${userId}.${signature}`;
}

/** Returns the user id for a valid unsubscribe token, otherwise null. */
export function verifyDigestUnsubscribeToken(token: string): string | null {
  const raw = (token || '').trim();
  const index = raw.lastIndexOf('.');
  if (index <= 0) return null;
  const userId = raw.slice(0, index);
  const signature = raw.slice(index + 1);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId) || !signature) return null;
  const expected = crypto.createHmac('sha256', digestSecret()).update(userId).digest('base64url');
  const givenBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (givenBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(givenBuffer, expectedBuffer)) return null;
  return userId;
}

/** Put jobs from followed companies first, then newest jobs first. */
export function orderDigestJobs<T extends Pick<WeeklyDigestJob, 'companyName' | 'discoveredAt'>>(jobsList: T[], followedCompanyKeys: string[]): T[] {
  const followed = new Set(followedCompanyKeys);
  const rank = (job: T) => (followed.has(companyKey(job.companyName)) ? 0 : 1);
  return [...jobsList].sort((a, b) => rank(a) - rank(b) || Date.parse(b.discoveredAt) - Date.parse(a.discoveredAt));
}

/** Weekly remote digest (plain text + HTML) built only from real active remote listings. */
export function buildWeeklyRemoteDigest(input: WeeklyDigestInput): WeeklyDigestEmail {
  const appUrl = input.appUrl.replace(/\/$/, '');
  const count = input.jobs.length;
  const subject = input.test
    ? `[Test] JOBVANTA remote weekly · ${count} remote job${count === 1 ? '' : 's'}`
    : `JOBVANTA remote weekly · ${count} new remote job${count === 1 ? '' : 's'}`;
  const introText = input.test
    ? input.fallbackJobs
      ? `This is a test email from JOBVANTA. It shows the weekly remote digest with ${count} current remote job${count === 1 ? '' : 's'} from JOBVANTA. Your real weekly digest lists new remote jobs that match your remote job alerts.`
      : `This is a test email from JOBVANTA. It shows the weekly remote digest with ${count} new remote job${count === 1 ? '' : 's'} from the last 7 days that match your remote job alerts.`
    : `Here ${count === 1 ? 'is' : 'are'} ${count} new remote job${count === 1 ? '' : 's'} added to JOBVANTA in the last 7 days that match your remote job alerts:`;
  const introHtml = input.test
    ? input.fallbackJobs
      ? `This is a test email from JOBVANTA. It shows the weekly remote digest with <strong>${count}</strong> current remote job${count === 1 ? '' : 's'} from JOBVANTA. Your real weekly digest lists new remote jobs that match your remote job alerts.`
      : `This is a test email from JOBVANTA. It shows the weekly remote digest with <strong>${count}</strong> new remote job${count === 1 ? '' : 's'} from the last 7 days that match your remote job alerts.`
    : `Here ${count === 1 ? 'is' : 'are'} <strong>${count}</strong> new remote job${count === 1 ? '' : 's'} added to JOBVANTA in the last 7 days that match your remote job alerts:`;
  const companies = (input.topCompanies ?? []).filter((company) => company.name.trim() && company.count > 0).slice(0, 5);
  const settingsUrl = `${appUrl}/settings`;
  const searchesUrl = `${appUrl}/searches`;
  const weeklyUrl = `${appUrl}/nomad/weekly`;
  const unsubscribeUrl = input.unsubscribeUrl || settingsUrl;
  const footerText = input.test
    ? `You asked for this test email in Settings (${settingsUrl}).`
    : `You get this email because you have a remote job alert turned on. Change alerts in Saved Searches (${searchesUrl}) or Notifications (${settingsUrl}).`;
  const footerHtml = input.test
    ? `You asked for this test email in <a href="${escapeHtml(settingsUrl)}" style="color:#059669">Settings</a>.`
    : `You get this email because you have a remote job alert turned on. <a href="${escapeHtml(settingsUrl)}" style="color:#059669">Change alerts in Settings</a> or <a href="${escapeHtml(searchesUrl)}" style="color:#059669">Saved Searches</a>.`;

  const rows = input.jobs.map((job, index) => {
    const scope = REMOTE_SCOPE_LABELS[job.remoteScope] ?? 'Region not stated';
    return {
      index: index + 1,
      job,
      pay: formatSalary(job),
      jobUrl: `${appUrl}/jobs/${job.id}`,
      meta: `${job.location} · ${scope} · ${job.sourceName || 'job source'}`,
    };
  });

  const textLines: string[] = [
    `Hi ${input.userName},`,
    '',
    introText,
    '',
  ];
  for (const row of rows) {
    textLines.push(`${row.index}. ${row.job.title} — ${row.job.companyName}`);
    textLines.push(`   ${row.meta}`);
    if (row.pay) textLines.push(`   Pay stated: ${row.pay}`);
    textLines.push(`   ${row.jobUrl}`);
  }
  textLines.push('');
  if (companies.length > 0) {
    textLines.push('Top remote-hiring companies this week:');
    for (const company of companies) {
      textLines.push(`   ${company.name} (${company.count} new remote role${company.count === 1 ? '' : 's'})`);
    }
    textLines.push('');
  }
  textLines.push(
    `See all new remote jobs this week: ${weeklyUrl}`,
    `Browse the Nomad Center: ${appUrl}/nomad`,
    '',
    footerText,
    `Turn off the weekly remote digest: ${unsubscribeUrl}`,
  );
  const text = textLines.join('\n');

  const jobBlocks = rows
    .map(
      (row) => `
      <tr><td style="padding:14px 0;border-top:1px solid #e2e8f0">
        <a href="${escapeHtml(row.jobUrl)}" style="color:#0f172a;font-size:15px;font-weight:700;text-decoration:none">${row.index}. ${escapeHtml(row.job.title)}</a>
        <div style="color:#334155;font-size:14px;margin-top:2px">${escapeHtml(row.job.companyName)}</div>
        <div style="color:#64748b;font-size:12px;margin-top:4px">${escapeHtml(row.meta)}</div>
        ${row.pay ? `<div style="color:#047857;font-size:12px;font-weight:600;margin-top:4px">Pay stated: ${escapeHtml(row.pay)}</div>` : ''}
        <div style="margin-top:6px"><a href="${escapeHtml(row.jobUrl)}" style="color:#059669;font-size:12px;font-weight:700;text-decoration:none">View remote job →</a></div>
      </td></tr>`,
    )
    .join('');

  const companyBlock =
    companies.length > 0
      ? `
    <div style="margin:20px 0 0;padding:14px 16px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px">
      <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#065f46">Top remote-hiring companies this week</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#334155">${companies
        .map((company) => `${escapeHtml(company.name)} <span style="color:#64748b">(${company.count})</span>`)
        .join(' · ')}</p>
    </div>`
      : '';

  const html = `<!doctype html><html lang="en"><body style="margin:0;padding:24px 12px;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#0f172a">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:24px">
    <p style="margin:0;font-size:20px;font-weight:800;letter-spacing:-0.02em">JOBVANTA</p>
    <p style="margin:2px 0 18px;font-size:12px;color:#64748b">Nomad Center · weekly remote update</p>
    <p style="margin:0 0 8px;font-size:15px">Hi ${escapeHtml(input.userName)},</p>
    <p style="margin:0 0 8px;font-size:14px;line-height:1.6;color:#334155">${introHtml}</p>
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse">${jobBlocks}</table>
    ${companyBlock}
    <div style="margin:22px 0 0">
      <a href="${escapeHtml(weeklyUrl)}" style="display:inline-block;background:#059669;color:#ffffff;font-size:14px;font-weight:700;padding:10px 16px;border-radius:10px;text-decoration:none">See all new remote jobs this week →</a>
    </div>
    <p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#64748b">Every listing above is marked remote by its source. Hybrid and on-site roles never appear in this digest. Open the original listing before you apply.</p>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0 12px"/>
    <p style="margin:0;font-size:12px;line-height:1.6;color:#64748b">${footerHtml}</p>
    <p style="margin:6px 0 0;font-size:12px;line-height:1.6;color:#64748b"><a href="${escapeHtml(unsubscribeUrl)}" style="color:#64748b">Turn off the weekly remote digest</a></p>
  </div></body></html>`;

  return { subject, text, html };
}

const digestJobColumns = {
  id: jobs.id,
  title: jobs.title,
  companyName: jobs.companyName,
  location: jobs.location,
  remoteScope: jobs.remoteScope,
  sourceName: jobs.sourceName,
  discoveredAt: jobs.discoveredAt,
  salaryMin: jobs.salaryMin,
  salaryMax: jobs.salaryMax,
  salaryCurrency: jobs.salaryCurrency,
  salaryPeriod: jobs.salaryPeriod,
  salaryRaw: jobs.salaryRaw,
};

type DigestJobQueryRow = {
  id: string;
  title: string;
  companyName: string;
  location: string;
  remoteScope: string | null;
  sourceName: string;
  discoveredAt: Date;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  salaryRaw: string | null;
};

function toWeeklyDigestJob(row: DigestJobQueryRow): WeeklyDigestJob {
  return {
    id: row.id,
    title: row.title,
    companyName: row.companyName,
    location: row.location,
    remoteScope: (row.remoteScope as RemoteScope) || 'UNKNOWN',
    sourceName: row.sourceName,
    discoveredAt: row.discoveredAt.toISOString(),
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    salaryCurrency: row.salaryCurrency,
    salaryPeriod: row.salaryPeriod,
    salaryRaw: row.salaryRaw,
  };
}

function topCompaniesFromJobs(items: WeeklyDigestJob[], limit = 5): WeeklyDigestCompany[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const companyName = item.companyName.trim();
    if (companyName) counts.set(companyName, (counts.get(companyName) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

/** Remote alert filters from saved searches. Other searches are ignored. */
function remoteFiltersFromSearches(searches: Array<{ params: unknown }>): SavedSearchFilters[] {
  const list: SavedSearchFilters[] = [];
  for (const search of searches) {
    try {
      const filters = normalizeSavedSearchParams(search.params);
      if (filters.workplace === 'REMOTE') list.push(filters);
    } catch {
      // Ignore malformed legacy params.
    }
  }
  return list;
}

/** Real remote jobs for one user, with jobs from followed companies first. */
async function collectDigestJobs(
  userId: string,
  filtersList: SavedSearchFilters[],
  profile: ReturnType<typeof normalizeProfile>,
  cutoff: Date,
): Promise<{ jobs: WeeklyDigestJob[]; topCompanies: WeeklyDigestCompany[] } | null> {
  const db = await getDb();
  const found = new Map<string, WeeklyDigestJob>();
  for (const filters of filtersList) {
    try {
      const where = buildWhere(savedSearchToSearchParams(filters), profile);
      if (!where) continue;
      const matches = await db
        .select(digestJobColumns)
        .from(jobs)
        .where(and(where, gte(jobs.discoveredAt, cutoff), eq(jobs.status, 'ACTIVE'), eq(jobs.isActive, true)))
        .orderBy(desc(jobs.discoveredAt))
        .limit(12);
      for (const match of matches) found.set(match.id, toWeeklyDigestJob(match));
    } catch (error) {
      console.error('Weekly digest search failed', error);
    }
  }
  if (found.size === 0) return null;
  const followedRows = await db.select({ companyKey: companyFollows.companyKey }).from(companyFollows).where(eq(companyFollows.userId, userId));
  const ordered = orderDigestJobs(Array.from(found.values()), followedRows.map((row) => row.companyKey));
  return { jobs: ordered.slice(0, 8), topCompanies: topCompaniesFromJobs(Array.from(found.values())) };
}

async function latestActiveRemoteJobs(limit = 5): Promise<WeeklyDigestJob[]> {
  const db = await getDb();
  const rows = await db
    .select(digestJobColumns)
    .from(jobs)
    .where(and(eq(jobs.status, 'ACTIVE'), eq(jobs.isActive, true), or(eq(jobs.isRemote, true), eq(jobs.workplaceType, 'REMOTE'))))
    .orderBy(desc(jobs.discoveredAt))
    .limit(limit);
  return rows.map(toWeeklyDigestJob);
}

/**
 * Weekly email digest for users with remote saved-search alerts on. Sends at
 * most once every 6.5 days, so the hourly cron can call it safely. When email
 * delivery is not configured, it reports that and sends nothing.
 */
export async function sendWeeklyRemoteDigest(options?: { force?: boolean; now?: Date }): Promise<WeeklyRemoteDigestResult> {
  if (!isEmailConfigured()) return { sent: 0, recipients: 0, skipped: 'email_not_configured' };
  const db = await getDb();
  const now = options?.now ?? new Date();

  const settingRows = await db.select().from(platformSettings).where(eq(platformSettings.key, DIGEST_KEY)).limit(1);
  const last = (settingRows[0]?.value ?? null) as { lastSentAt?: string } | null;
  if (!options?.force && last?.lastSentAt && Number.isFinite(Date.parse(last.lastSentAt)) && now.getTime() - Date.parse(last.lastSentAt) < MIN_GAP_MS) {
    return { sent: 0, recipients: 0, skipped: 'not_due' };
  }

  const searches = await db.select().from(savedSearches).where(eq(savedSearches.alertsEnabled, true));
  const remoteByUser = new Map<string, SavedSearchFilters[]>();
  for (const search of searches) {
    try {
      const filters = normalizeSavedSearchParams(search.params);
      if (filters.workplace !== 'REMOTE') continue;
      const list = remoteByUser.get(search.userId) ?? [];
      list.push(filters);
      remoteByUser.set(search.userId, list);
    } catch {
      // Ignore malformed legacy params.
    }
  }

  const markSent = async () => {
    const value = { lastSentAt: now.toISOString() };
    await db
      .insert(platformSettings)
      .values({ key: DIGEST_KEY, value })
      .onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedAt: now } });
  };

  if (remoteByUser.size === 0) {
    await markSent();
    return { sent: 0, recipients: 0, skipped: 'no_remote_alerts' };
  }

  const userRows = await db
    .select()
    .from(users)
    .where(and(inArray(users.id, Array.from(remoteByUser.keys())), inArray(users.role, ['USER', 'ADMIN']), eq(users.suspended, false)));
  const cutoff = new Date(now.getTime() - WEEK_MS);
  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  let sent = 0;
  let recipients = 0;

  for (const userRow of userRows) {
    const settings = normalizeSettings(userRow.settings).notifications;
    if (!emailAllowedBySettings(userRow.settings) || settings.savedSearches === false || settings.remoteDigest === false) continue;
    const profile = normalizeProfile(userRow.profile);
    const data = await collectDigestJobs(userRow.id, remoteByUser.get(userRow.id) ?? [], profile, cutoff);
    if (!data) continue;
    recipients += 1;
    const unsubscribeUrl = `${appUrl}/api/nomad/digest/unsubscribe?token=${encodeURIComponent(createDigestUnsubscribeToken(userRow.id))}`;
    const email = buildWeeklyRemoteDigest({
      userName: userRow.name,
      jobs: data.jobs,
      appUrl,
      topCompanies: data.topCompanies,
      unsubscribeUrl,
    });
    const ok = await sendEmail({ to: userRow.email, subject: email.subject, text: email.text, html: email.html, unsubscribeUrl });
    if (ok) sent += 1;
  }

  // If every delivery failed, do not record the week as sent. The next cron
  // run should try again. If nobody had matching jobs, record it as usual.
  if (recipients > 0 && sent === 0) {
    return { sent: 0, recipients, skipped: 'send_failed' };
  }

  await markSent();
  return { sent, recipients, skipped: null };
}

export interface TestDigestResult {
  sent: boolean;
  jobs: number;
  error: 'email_not_configured' | 'user_not_found' | 'no_jobs' | 'send_failed' | null;
  /** Why Resend refused the send, when the send failed. */
  failure?: EmailFailure;
}

/**
 * Send one real test copy of the weekly remote digest to the signed-in user.
 * Uses the same matched remote jobs as the weekly email. If there are no
 * matches yet, it uses current active remote jobs and says so in the email.
 */
export async function sendTestDigestToUser(userId: string, now = new Date()): Promise<TestDigestResult> {
  if (!isEmailConfigured()) return { sent: false, jobs: 0, error: 'email_not_configured' };
  const db = await getDb();
  const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const userRow = userRows[0];
  if (!userRow) return { sent: false, jobs: 0, error: 'user_not_found' };
  const searchRows = await db
    .select()
    .from(savedSearches)
    .where(and(eq(savedSearches.userId, userId), eq(savedSearches.alertsEnabled, true)));
  const filtersList = remoteFiltersFromSearches(searchRows);
  const profile = normalizeProfile(userRow.profile);
  const cutoff = new Date(now.getTime() - WEEK_MS);
  let data = filtersList.length > 0 ? await collectDigestJobs(userId, filtersList, profile, cutoff) : null;
  let fallbackJobs = false;
  if (!data) {
    const latest = await latestActiveRemoteJobs();
    if (latest.length === 0) return { sent: false, jobs: 0, error: 'no_jobs' };
    fallbackJobs = true;
    data = { jobs: latest, topCompanies: topCompaniesFromJobs(latest) };
  }
  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  const unsubscribeUrl = `${appUrl}/api/nomad/digest/unsubscribe?token=${encodeURIComponent(createDigestUnsubscribeToken(userRow.id))}`;
  const email = buildWeeklyRemoteDigest({
    userName: userRow.name,
    jobs: data.jobs,
    appUrl,
    topCompanies: data.topCompanies,
    unsubscribeUrl,
    test: true,
    fallbackJobs,
  });
  const result = await sendEmailResult({ to: userRow.email, subject: email.subject, text: email.text, html: email.html, unsubscribeUrl });
  if (!result.ok) return { sent: false, jobs: 0, error: 'send_failed', failure: result.failure };
  return { sent: true, jobs: data.jobs.length, error: null };
}
