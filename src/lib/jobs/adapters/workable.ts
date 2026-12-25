import type { AdapterResult, JobSourceAdapter } from './types';
import { envList, fetchJson, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';
import { htmlToText } from '@/lib/utils';

interface WorkableLocation {
  country?: string;
  countryCode?: string;
  city?: string;
  region?: string;
  hidden?: boolean;
}

interface WorkableJob {
  title?: string;
  shortcode?: string;
  code?: string;
  employment_type?: string;
  telecommuting?: boolean;
  department?: string;
  function?: string;
  industry?: string;
  url?: string;
  shortlink?: string;
  application_url?: string;
  published_on?: string;
  created_at?: string;
  country?: string;
  city?: string;
  state?: string;
  locations?: WorkableLocation[];
  description?: string;
}

interface WorkableAccount {
  name?: string;
  jobs?: WorkableJob[];
}

const DEFAULT_ACCOUNTS = ['huggingface'];

function accounts(): string[] {
  return envList('WORKABLE_ACCOUNTS', DEFAULT_ACCOUNTS).filter((a) => /^[a-z0-9][a-z0-9-]{0,62}$/i.test(a));
}

function locationOf(job: WorkableJob): string {
  const parts = [job.city, job.state, job.country].filter(Boolean).join(', ');
  return parts;
}

/**
 * Public Workable careers widget feed. Configure account slugs with
 * WORKABLE_ACCOUNTS (the slug in apply.workable.com/{account}). Multi-location
 * postings that Workable returns as several rows are folded into one listing.
 */
export const workableAdapter: JobSourceAdapter = {
  id: 'workable',
  name: 'Workable company career sites',
  category: 'Employer career sites',
  description:
    'Official careers-widget feeds for companies that use Workable. Configure accounts with WORKABLE_ACCOUNTS (for example huggingface).',
  homepage: 'https://www.workable.com',
  requiredEnv: [],
  isConfigured: () => accounts().length > 0,
  async fetchJobs({ limit }): Promise<AdapterResult> {
    const list = accounts();
    const perBoard = Math.max(4, Math.ceil(limit / Math.max(1, list.length)));
    const jobs: AdapterResult['jobs'] = [];
    let complete = list.length > 0;
    let truncated = false;
    const errors: string[] = [];

    for (const account of list) {
      try {
        const data = await fetchJson<WorkableAccount>(
          `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(account)}?details=true`,
          {},
          30000,
        );
        const rows = Array.isArray(data.jobs) ? data.jobs : [];
        const groups = new Map<string, { job: WorkableJob; locations: string[] }>();
        for (const job of rows) {
          const key = job.shortcode || job.code || job.url || job.title || '';
          if (!key || !job.title) continue;
          const loc = locationOf(job);
          const existing = groups.get(key);
          if (existing) {
            if (loc && !existing.locations.includes(loc)) existing.locations.push(loc);
          } else {
            const locations: string[] = [];
            for (const entry of job.locations ?? []) {
              if (entry.hidden) continue;
              const text = [entry.city, entry.region, entry.country].filter(Boolean).join(', ');
              if (text && !locations.includes(text)) locations.push(text);
            }
            if (loc && !locations.includes(loc)) locations.unshift(loc);
            groups.set(key, { job, locations });
          }
        }
        const entries = Array.from(groups.entries());
        if (entries.length > perBoard) truncated = true;
        const companyName = data.name || account.charAt(0).toUpperCase() + account.slice(1);
        for (const [key, { job, locations }] of entries.slice(0, perBoard)) {
          const fallbackUrl = `https://apply.workable.com/j/${encodeURIComponent(key)}`;
          const sourceUrl = safeUrl(job.url, safeUrl(job.shortlink, fallbackUrl));
          if (!sourceUrl) continue;
          const applicationUrl = safeUrl(job.application_url, sourceUrl);
          const isRemote = job.telecommuting === true;
          const location = locations.slice(0, 4).join('; ') || (isRemote ? 'Remote' : 'Location not specified');
          jobs.push(
            normalizeJob({
              source: 'workable',
              sourceName: `Workable · ${companyName}`,
              sourceId: `${account}:${key}`,
              sourceUrl,
              applicationUrl,
              title: job.title ?? '',
              companyName,
              description: htmlToText(job.description || ''),
              location,
              tags: [job.department, job.function, job.industry].filter(Boolean) as string[],
              department: job.department || '',
              categoryHint: job.function || job.department || '',
              employmentTypeHint: job.employment_type || '',
              workplaceHint: isRemote ? 'remote' : '',
              remoteHint: isRemote,
              postedAt: parseDateSafe(job.published_on || job.created_at),
            }),
          );
        }
      } catch (error) {
        complete = false;
        errors.push(`${account}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    if (truncated) complete = false;
    const limited = jobs.slice(0, limit);
    if (limited.length < jobs.length) complete = false;
    return {
      jobs: limited,
      complete,
      note: errors.length
        ? `Some boards failed: ${errors.join('; ')}`
        : complete
          ? undefined
          : 'Newest postings per board; old listings are not auto-closed.',
    };
  },
};
