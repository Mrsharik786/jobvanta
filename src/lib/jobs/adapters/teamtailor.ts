import type { AdapterResult, JobSourceAdapter } from './types';
import { envList, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';
import { htmlToText } from '@/lib/utils';

interface TeamtailorAddress {
  streetAddress?: string | null;
  addressLocality?: string | null;
  addressRegion?: string | null;
  addressCountry?: string | null;
}

interface TeamtailorLocation {
  name?: string | null;
  address?: TeamtailorAddress | TeamtailorAddress[] | null;
}

interface TeamtailorJobPosting {
  title?: string;
  description?: string;
  datePosted?: string;
  validThrough?: string | null;
  employmentType?: string | string[];
  hiringOrganization?: { name?: string };
  jobLocation?: TeamtailorLocation | TeamtailorLocation[] | null;
  jobLocationType?: string | string[] | null;
}

interface TeamtailorItem {
  id?: string;
  title?: string;
  url?: string;
  date_published?: string;
  content_html?: string;
  _jobposting?: TeamtailorJobPosting;
}

interface TeamtailorFeed {
  title?: string;
  next_url?: string | null;
  items?: TeamtailorItem[];
}

const DEFAULT_COMPANIES = ['proxima'];
const USER_AGENT = 'JOBVANTA/1.0 (job discovery)';

function companies(): string[] {
  return envList('TEAMTAILOR_COMPANIES', DEFAULT_COMPANIES).filter((c) => /^[a-z0-9][a-z0-9-]{0,62}$/i.test(c));
}

function asArray<T>(value: T | T[] | null | undefined): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * Public Teamtailor careers-site JSON Feed (jobs.json). Configure subdomains
 * with TEAMTAILOR_COMPANIES (the slug in {company}.teamtailor.com). Some
 * career sites disable the feed; those boards report an error and no jobs.
 */
export const teamtailorAdapter: JobSourceAdapter = {
  id: 'teamtailor',
  name: 'Teamtailor company career sites',
  category: 'Employer career sites',
  description:
    'Public JSON Feed on Teamtailor career sites, with full descriptions and schema.org JobPosting data. Configure subdomains with TEAMTAILOR_COMPANIES (for example proxima).',
  homepage: 'https://www.teamtailor.com',
  requiredEnv: [],
  isConfigured: () => companies().length > 0,
  async fetchJobs({ limit }): Promise<AdapterResult> {
    const list = companies();
    const perBoard = Math.max(4, Math.ceil(limit / Math.max(1, list.length)));
    const jobs: AdapterResult['jobs'] = [];
    let complete = list.length > 0;
    let truncated = false;
    const errors: string[] = [];

    for (const company of list) {
      try {
        const origin = `https://${company}.teamtailor.com`;
        let next: string | null = `${origin}/jobs.json`;
        let feedTitle = '';
        const items: TeamtailorItem[] = [];
        let pages = 0;
        while (next && pages < 5) {
          const res = await fetch(next, {
            headers: { Accept: 'application/feed+json, application/json', 'User-Agent': USER_AGENT },
            signal: AbortSignal.timeout(30000),
            cache: 'no-store',
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = (await res.json()) as TeamtailorFeed;
          if (pages === 0) feedTitle = data.title || '';
          items.push(...(Array.isArray(data.items) ? data.items : []));
          pages += 1;
          const candidate = typeof data.next_url === 'string' ? data.next_url : null;
          if (candidate) {
            try {
              const parsed = new URL(candidate, origin);
              const allowed = parsed.protocol === 'https:' && (parsed.hostname === `${company}.teamtailor.com` || parsed.hostname.endsWith('.teamtailor.com'));
              next = allowed ? parsed.toString() : null;
            } catch {
              next = null;
            }
          } else {
            next = null;
          }
        }
        if (next) truncated = true;
        if (items.length > perBoard) truncated = true;

        for (const item of items.slice(0, perBoard)) {
          const jp = item._jobposting;
          const title = (item.title || jp?.title || '').trim();
          const id = item.id || item.url;
          if (!title || !id) continue;
          const sourceUrl = safeUrl(item.url);
          if (!sourceUrl) continue;
          const remoteType = asArray(jp?.jobLocationType).join(' ');
          const isRemote = /telecommute|remote/i.test(remoteType);
          const locations: string[] = [];
          for (const place of asArray(jp?.jobLocation)) {
            const addresses = asArray(place.address);
            if (addresses.length === 0 && place.name && !locations.includes(place.name)) locations.push(place.name);
            for (const address of addresses) {
              const text = [address.addressLocality, address.addressRegion, address.addressCountry].filter(Boolean).join(', ');
              if (text && !locations.includes(text)) locations.push(text);
            }
          }
          const companyName = feedTitle || jp?.hiringOrganization?.name || company.charAt(0).toUpperCase() + company.slice(1);
          const description = htmlToText(item.content_html || jp?.description || '');
          jobs.push(
            normalizeJob({
              source: 'teamtailor',
              sourceName: `Teamtailor · ${companyName}`,
              sourceId: `${company}:${id}`,
              sourceUrl,
              applicationUrl: sourceUrl,
              title,
              companyName,
              description,
              location: locations.slice(0, 4).join('; ') || (isRemote ? 'Remote' : 'Location not specified'),
              employmentTypeHint: asArray(jp?.employmentType).join(' '),
              workplaceHint: isRemote ? 'remote' : '',
              remoteHint: isRemote,
              postedAt: parseDateSafe(item.date_published || jp?.datePosted),
              expiresAt: parseDateSafe(jp?.validThrough),
            }),
          );
        }
      } catch (error) {
        complete = false;
        errors.push(`${company}: ${error instanceof Error ? error.message : String(error)}`);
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
