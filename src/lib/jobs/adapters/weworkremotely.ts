import type { AdapterResult, JobSourceAdapter } from './types';
import { fetchText, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';
import { decodeEntities, htmlToText } from '@/lib/utils';

export interface WwrItem {
  title?: string;
  region?: string;
  country?: string;
  skills?: string;
  category?: string;
  type?: string;
  description?: string;
  link?: string;
  guid?: string;
  pubDate?: string;
  expiresAt?: string;
}

function readTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  if (!m) return '';
  const raw = m[1]!.replace(/^\s*<!\[CDATA\[/, '').replace(/\]\]>\s*$/, '');
  return decodeEntities(raw).trim();
}

/** Read the We Work Remotely RSS XML into plain item records. */
export function parseWwrXml(xml: string): WwrItem[] {
  const items: WwrItem[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const block = m[1]!;
    items.push({
      title: readTag(block, 'title'),
      region: readTag(block, 'region'),
      country: readTag(block, 'country'),
      skills: readTag(block, 'skills'),
      category: readTag(block, 'category'),
      type: readTag(block, 'type'),
      description: readTag(block, 'description'),
      link: readTag(block, 'link'),
      guid: readTag(block, 'guid'),
      pubDate: readTag(block, 'pubDate'),
      expiresAt: readTag(block, 'expires_at'),
    });
  }
  return items;
}

/**
 * Convert We Work Remotely RSS items into normalized remote listings.
 * Item titles use the "Company: Role" format, and the description is escaped HTML.
 */
export function parseWwrItems(items: WwrItem[], limit: number): AdapterResult['jobs'] {
  const jobs: AdapterResult['jobs'] = [];
  for (const item of items) {
    const rawTitle = (item.title || '').trim();
    if (!rawTitle) continue;
    const sep = rawTitle.indexOf(': ');
    const companyName = sep > 0 ? rawTitle.slice(0, sep).trim() : 'Company not specified';
    const title = sep > 0 ? rawTitle.slice(sep + 2).trim() : rawTitle;
    const sourceUrl = safeUrl(item.guid) || safeUrl(item.link);
    const applicationUrl = safeUrl(item.link) || sourceUrl;
    if (!sourceUrl || !applicationUrl) continue;

    const region = (item.region || '').trim();
    let location = 'Remote';
    if (/anywhere in the world|worldwide/i.test(region)) location = 'Worldwide';
    else if (region) location = region;
    else if (item.country) {
      const countries = item.country.split(',').map((c) => c.trim()).filter(Boolean);
      location = countries.length > 0 && countries.length <= 3 ? countries.join(', ') : 'Multiple countries';
    }

    const skills = (item.skills || '')
      .split(',')
      .map((s) => s.replace(/^and\s+/i, '').trim())
      .filter((s) => s && s.length <= 60);
    const tags = Array.from(new Set([...skills, item.category || ''].map((t) => t.trim()).filter(Boolean))).slice(0, 20);

    jobs.push(
      normalizeJob({
        source: 'weworkremotely',
        sourceName: 'We Work Remotely',
        sourceId: String(item.guid || applicationUrl),
        sourceUrl,
        applicationUrl,
        title,
        companyName,
        description: htmlToText(item.description || ''),
        location,
        tags,
        categoryHint: item.category || '',
        employmentTypeHint: item.type || '',
        postedAt: parseDateSafe(item.pubDate),
        expiresAt: parseDateSafe(item.expiresAt),
        remoteHint: true,
        workplaceHint: 'remote',
      }),
    );
    if (jobs.length >= limit) break;
  }
  return jobs;
}

/** We Work Remotely public RSS feed. Every listing links back to its We Work Remotely page. */
export const weWorkRemotelyAdapter: JobSourceAdapter = {
  id: 'weworkremotely',
  name: 'We Work Remotely',
  category: 'Remote-first job board',
  description: 'Remote-only jobs from the We Work Remotely public RSS feed across programming, design, marketing, support, and management.',
  homepage: 'https://weworkremotely.com',
  requiredEnv: [],
  isConfigured: () => true,
  async fetchJobs({ limit }): Promise<AdapterResult> {
    const xml = await fetchText('https://weworkremotely.com/remote-jobs.rss', {}, 30000);
    const jobs = parseWwrItems(parseWwrXml(xml), Math.max(1, limit));
    return { jobs, complete: false, note: 'Latest We Work Remotely feed items; older listings are not auto-closed.' };
  },
};
