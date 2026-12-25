import type { AdapterResult, JobSourceAdapter } from './types';
import { envList, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';
import { decodeEntities, htmlToText } from '@/lib/utils';

const DEFAULT_COMPANIES = ['personio'];
const USER_AGENT = 'JOBVANTA/1.0 (job discovery)';

function companies(): string[] {
  return envList('PERSONIO_COMPANIES', DEFAULT_COMPANIES).filter((c) => /^[a-z0-9][a-z0-9-]{0,62}$/i.test(c));
}

function unwrapCdata(value: string): string {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
}

/** Read the first matching XML element in a block. Handles CDATA and entities. */
function firstTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(re);
  if (!match) return '';
  return decodeEntities(unwrapCdata(match[1] || '')).replace(/\s+/g, ' ').trim();
}

/**
 * Public Personio job XML feed. Configure subdomains with PERSONIO_COMPANIES
 * (the slug in {company}.jobs.personio.de). The feed lists every published
 * position with its description blocks.
 */
export const personioAdapter: JobSourceAdapter = {
  id: 'personio',
  name: 'Personio company career sites',
  category: 'Employer career sites',
  description:
    'Official XML feed for companies that use Personio career sites (common in Germany and Europe). Configure subdomains with PERSONIO_COMPANIES (for example personio).',
  homepage: 'https://www.personio.com',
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
        const res = await fetch(`https://${company}.jobs.personio.de/xml?language=en`, {
          headers: { Accept: 'application/xml, text/xml', 'User-Agent': USER_AGENT },
          signal: AbortSignal.timeout(30000),
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const xml = await res.text();
        if (!/<workzag-jobs[\s>]/i.test(xml)) throw new Error('Unexpected response: not a Personio job feed');
        const positions = Array.from(xml.matchAll(/<position>([\s\S]*?)<\/position>/gi)).map((m) => m[1] || '');
        if (positions.length > perBoard) truncated = true;

        for (const block of positions.slice(0, perBoard)) {
          const top = block.replace(/<jobDescriptions>[\s\S]*?<\/jobDescriptions>/i, '');
          const id = firstTag(top, 'id');
          const title = firstTag(top, 'name');
          if (!id || !title) continue;
          const office = firstTag(top, 'office');
          const extraBlock = block.match(/<additionalOffices>([\s\S]*?)<\/additionalOffices>/i)?.[1] || '';
          const extraOffices = Array.from(extraBlock.matchAll(/<office>([\s\S]*?)<\/office>/gi)).map((m) =>
            decodeEntities(unwrapCdata(m[1] || '')).replace(/\s+/g, ' ').trim(),
          );
          const locations = Array.from(new Set([office, ...extraOffices].filter(Boolean)));
          const descBlock = block.match(/<jobDescriptions>([\s\S]*?)<\/jobDescriptions>/i)?.[1] || '';
          const sections = Array.from(descBlock.matchAll(/<jobDescription>([\s\S]*?)<\/jobDescription>/gi)).map((m) => m[1] || '');
          const description = sections
            .map((section) => {
              const heading = firstTag(section, 'name');
              const value = firstTag(section, 'value');
              const text = htmlToText(value);
              if (!text) return '';
              return heading ? `${heading}\n${text}` : text;
            })
            .filter(Boolean)
            .join('\n\n');
          const subcompany = firstTag(top, 'subcompany');
          const department = firstTag(top, 'department');
          const recruitingCategory = firstTag(top, 'recruitingCategory');
          const employmentType = firstTag(top, 'employmentType');
          const seniority = firstTag(top, 'seniority');
          const schedule = firstTag(top, 'schedule');
          const keywords = firstTag(top, 'keywords')
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean);
          const companyName = subcompany || company.charAt(0).toUpperCase() + company.slice(1);
          const url = `https://${company}.jobs.personio.de/job/${encodeURIComponent(id)}`;
          const sourceUrl = safeUrl(url);
          if (!sourceUrl) continue;
          jobs.push(
            normalizeJob({
              source: 'personio',
              sourceName: `Personio · ${companyName}`,
              sourceId: `${company}:${id}`,
              sourceUrl,
              applicationUrl: sourceUrl,
              title,
              companyName,
              description,
              location: locations.join('; ') || 'Location not specified',
              tags: [...keywords, department, recruitingCategory].filter(Boolean).slice(0, 20),
              department: department || recruitingCategory || '',
              categoryHint: department || recruitingCategory || '',
              employmentTypeHint: `${employmentType} ${schedule}`.trim(),
              postedAt: parseDateSafe(firstTag(top, 'createdAt')),
              // Personio seniority values: entry-level, experienced, executive, student.
              experienceHint:
                seniority === 'entry-level' ? 'ENTRY' : seniority === 'student' ? 'INTERNSHIP' : seniority === 'experienced' ? 'MID' : undefined,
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
