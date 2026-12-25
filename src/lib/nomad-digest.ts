import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { jobs, platformSettings, savedSearches, users } from '@/db/schema';
import { isEmailConfigured, sendEmail } from '@/lib/email';
import { normalizeProfile, normalizeSettings } from '@/lib/schemas';
import { buildWhere } from '@/lib/jobs/search';
import { normalizeSavedSearchParams, savedSearchToSearchParams, type SavedSearchFilters } from '@/lib/saved-searches';
import { REMOTE_SCOPE_LABELS } from '@/lib/remote-prefs';
import type { RemoteScope } from '@/lib/types';

const DIGEST_KEY = 'nomad.weeklyDigest';
const WEEK_MS = 7 * 86400000;
const MIN_GAP_MS = 6.5 * 86400000;

export interface WeeklyDigestJob {
  id: string;
  title: string;
  companyName: string;
  location: string;
  remoteScope: RemoteScope;
  sourceName: string;
  discoveredAt: string;
}

export interface WeeklyRemoteDigestResult {
  sent: number;
  recipients: number;
  skipped: string | null;
}

/** Plain-text weekly remote digest built only from real active remote listings. */
export function buildWeeklyRemoteDigest(input: { userName: string; jobs: WeeklyDigestJob[]; appUrl: string }): { subject: string; text: string } {
  const appUrl = input.appUrl.replace(/\/$/, '');
  const count = input.jobs.length;
  const subject = `JOBVANTA remote weekly · ${count} new remote job${count === 1 ? '' : 's'}`;
  const lines = input.jobs.map((job, index) => {
    const scope = REMOTE_SCOPE_LABELS[job.remoteScope] ?? 'Region not stated';
    return `${index + 1}. ${job.title} — ${job.companyName}\n   ${job.location} · ${scope} · ${job.sourceName || 'job source'}\n   ${appUrl}/jobs/${job.id}`;
  });
  const text = [
    `Hi ${input.userName},`,
    '',
    `Here ${count === 1 ? 'is' : 'are'} ${count} new remote job${count === 1 ? '' : 's'} added to JOBVANTA in the last 7 days that match your remote job alerts:`,
    '',
    ...lines,
    '',
    `See all new remote jobs this week: ${appUrl}/nomad/weekly`,
    `Browse the Nomad Center: ${appUrl}/nomad`,
    '',
    `You get this email because you have a remote job alert turned on. Change alerts in Saved Searches (${appUrl}/searches) or Notifications (${appUrl}/settings).`,
  ].join('\n');
  return { subject, text };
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
    if (!settings.email || settings.savedSearches === false) continue;
    const profile = normalizeProfile(userRow.profile);
    const found = new Map<string, WeeklyDigestJob>();
    for (const filters of remoteByUser.get(userRow.id) ?? []) {
      try {
        const where = buildWhere(savedSearchToSearchParams(filters), profile);
        if (!where) continue;
        const matches = await db
          .select({
            id: jobs.id,
            title: jobs.title,
            companyName: jobs.companyName,
            location: jobs.location,
            remoteScope: jobs.remoteScope,
            sourceName: jobs.sourceName,
            discoveredAt: jobs.discoveredAt,
          })
          .from(jobs)
          .where(and(where, gte(jobs.discoveredAt, cutoff), eq(jobs.status, 'ACTIVE'), eq(jobs.isActive, true)))
          .orderBy(desc(jobs.discoveredAt))
          .limit(12);
        for (const match of matches) {
          found.set(match.id, {
            id: match.id,
            title: match.title,
            companyName: match.companyName,
            location: match.location,
            remoteScope: (match.remoteScope as RemoteScope) || 'UNKNOWN',
            sourceName: match.sourceName,
            discoveredAt: match.discoveredAt.toISOString(),
          });
        }
      } catch (error) {
        console.error('Weekly digest search failed', error);
      }
    }
    const digestJobs = Array.from(found.values())
      .sort((a, b) => Date.parse(b.discoveredAt) - Date.parse(a.discoveredAt))
      .slice(0, 8);
    if (digestJobs.length === 0) continue;
    recipients += 1;
    const email = buildWeeklyRemoteDigest({ userName: userRow.name, jobs: digestJobs, appUrl });
    const ok = await sendEmail({ to: userRow.email, subject: email.subject, text: email.text });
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
