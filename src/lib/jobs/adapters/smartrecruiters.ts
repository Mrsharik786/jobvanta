import type { AdapterResult, JobSourceAdapter } from './types';
import { envList, fetchJson, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';
import { htmlToText } from '@/lib/utils';

interface SmartRecruitersLocation {
  city?: string;
  region?: string;
  country?: string;
  remote?: boolean;
  hybrid?: boolean;
  fullLocation?: string;
}

interface SmartRecruitersPosting {
  id?: string;
  name?: string;
  releasedDate?: string;
  location?: SmartRecruitersLocation;
  department?: { label?: string };
  function?: { label?: string };
  industry?: { label?: string };
  typeOfEmployment?: { label?: string };
  experienceLevel?: { label?: string };
  company?: { identifier?: string; name?: string };
}

interface SmartRecruitersDetail extends SmartRecruitersPosting {
  postingUrl?: string;
  applyUrl?: string;
  jobAd?: { sections?: Record<string, { title?: string; text?: string }> };
}

const DEFAULT_COMPANIES = ['HireVue', 'Ubisoft2'];
const SECTION_ORDER = ['companyDescription', 'jobDescription', 'qualifications', 'additionalInformation'];

function companies(): string[] {
  return envList('SMARTRECRUITERS_COMPANIES', DEFAULT_COMPANIES).filter((c) => /^[A-Za-z0-9][A-Za-z0-9_.-]{0,80}$/.test(c));
}

async function mapLimit<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]!);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Public SmartRecruiters Posting API for company career sites. Configure
 * company identifiers with SMARTRECRUITERS_COMPANIES (the slug in
 * jobs.smartrecruiters.com/{company}).
 */
export const smartRecruitersAdapter: JobSourceAdapter = {
  id: 'smartrecruiters',
  name: 'SmartRecruiters company career sites',
  category: 'Employer career sites',
  description:
    'Official job-board feeds for companies that use SmartRecruiters. Configure company identifiers with SMARTRECRUITERS_COMPANIES (for example HireVue,Ubisoft2).',
  homepage: 'https://www.smartrecruiters.com',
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
        const collected: SmartRecruitersPosting[] = [];
        let totalFound = 0;
        let offset = 0;
        while (collected.length < perBoard) {
          const pageSize = Math.min(100, perBoard - collected.length);
          const data = await fetchJson<{ totalFound?: number; content?: SmartRecruitersPosting[] }>(
            `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(company)}/postings?limit=${pageSize}&offset=${offset}`,
            {},
            30000,
          );
          const rows = Array.isArray(data.content) ? data.content : [];
          totalFound = typeof data.totalFound === 'number' ? data.totalFound : collected.length + rows.length;
          collected.push(...rows);
          offset += rows.length;
          if (rows.length < pageSize || offset >= totalFound) break;
        }
        const taken = collected.slice(0, perBoard);
        if (totalFound > taken.length || collected.length > taken.length) truncated = true;

        const enriched = await mapLimit(taken, 5, async (posting) => {
          if (!posting.id) return { posting, detail: null as SmartRecruitersDetail | null };
          try {
            const detail = await fetchJson<SmartRecruitersDetail>(
              `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(company)}/postings/${encodeURIComponent(posting.id)}`,
              {},
              20000,
            );
            return { posting, detail };
          } catch {
            return { posting, detail: null as SmartRecruitersDetail | null };
          }
        });

        for (const { posting, detail } of enriched) {
          const id = posting.id;
          const title = (detail?.name || posting.name || '').trim();
          if (!id || !title) continue;
          const fallbackUrl = `https://jobs.smartrecruiters.com/${encodeURIComponent(company)}/${encodeURIComponent(id)}`;
          const sourceUrl = safeUrl(detail?.postingUrl, fallbackUrl);
          if (!sourceUrl) continue;
          const applicationUrl = safeUrl(detail?.applyUrl, sourceUrl);
          const loc = detail?.location || posting.location;
          const location =
            loc?.fullLocation ||
            [loc?.city, loc?.region, loc?.country].filter(Boolean).join(', ') ||
            (loc?.remote ? 'Remote' : 'Location not specified');
          const sections = detail?.jobAd?.sections ?? {};
          const keys = [...SECTION_ORDER.filter((k) => sections[k]), ...Object.keys(sections).filter((k) => !SECTION_ORDER.includes(k))];
          const description = keys
            .map((key) => {
              const section = sections[key];
              const text = htmlToText(section?.text || '');
              if (!text) return '';
              return section?.title ? `${section.title}\n${text}` : text;
            })
            .filter(Boolean)
            .join('\n\n');
          const companyName = posting.company?.name || detail?.company?.name || company.charAt(0).toUpperCase() + company.slice(1);
          const department = detail?.department?.label || posting.department?.label || '';
          const fn = detail?.function?.label || posting.function?.label || '';
          jobs.push(
            normalizeJob({
              source: 'smartrecruiters',
              sourceName: `SmartRecruiters · ${companyName}`,
              sourceId: `${company}:${id}`,
              sourceUrl,
              applicationUrl,
              title,
              companyName,
              description,
              location,
              tags: [department, fn, detail?.industry?.label || posting.industry?.label || ''].filter(Boolean) as string[],
              department,
              categoryHint: department || fn,
              employmentTypeHint: detail?.typeOfEmployment?.label || posting.typeOfEmployment?.label || '',
              workplaceHint: loc?.hybrid ? 'hybrid' : loc?.remote ? 'remote' : '',
              remoteHint: loc?.remote === true,
              postedAt: parseDateSafe(detail?.releasedDate || posting.releasedDate),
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
