import type { AdapterResult, JobSourceAdapter } from './types';
import { envList, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';
import { htmlToText } from '@/lib/utils';

interface RecruiteeSalary {
  min?: string | number | null;
  max?: string | number | null;
  period?: string | null;
  currency?: string | null;
}

interface RecruiteeOffer {
  id?: number | string;
  title?: string;
  status?: string;
  slug?: string;
  location?: string;
  city?: string;
  state_name?: string;
  country?: string;
  remote?: boolean;
  hybrid?: boolean;
  on_site?: boolean;
  employment_type_code?: string;
  employment_type?: string;
  experience_code?: string;
  department?: string;
  category_code?: string;
  company_name?: string;
  description?: string;
  requirements?: string;
  careers_url?: string;
  careers_apply_url?: string;
  published_at?: string;
  close_at?: string | null;
  salary?: RecruiteeSalary | null;
}

interface RecruiteeResponse {
  offers?: RecruiteeOffer[];
}

const DEFAULT_COMPANIES = ['vandebron'];
const USER_AGENT = 'JOBVANTA/1.0 (job discovery)';

function companies(): string[] {
  return envList('RECRUITEE_COMPANIES', DEFAULT_COMPANIES).filter((c) => /^[a-z0-9][a-z0-9-]{0,62}$/i.test(c));
}

function toAmount(value: unknown): number | null {
  if (value == null) return null;
  const n = typeof value === 'number' ? value : parseFloat(String(value).replace(/[, ]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

function toPeriod(value: string | null | undefined): string {
  const t = (value || '').toLowerCase();
  if (t.includes('hour')) return 'HOUR';
  if (t.includes('day')) return 'DAY';
  if (t.includes('week')) return 'WEEK';
  if (t.includes('month')) return 'MONTH';
  return 'YEAR';
}

/**
 * Public Recruitee careers-site API. Configure subdomains with
 * RECRUITEE_COMPANIES (the slug in {company}.recruitee.com). Recruitee plans
 * to require a careers-site token from 10 February 2027; set
 * RECRUITEE_API_TOKEN to send it as X-Careers-Sites-Token when a site asks.
 */
export const recruiteeAdapter: JobSourceAdapter = {
  id: 'recruitee',
  name: 'Recruitee company career sites',
  category: 'Employer career sites',
  description:
    'Official offers feed for companies that use Recruitee. Configure subdomains with RECRUITEE_COMPANIES (for example vandebron); set RECRUITEE_API_TOKEN if a site requires a careers-site token.',
  homepage: 'https://www.recruitee.com',
  requiredEnv: [],
  isConfigured: () => companies().length > 0,
  async fetchJobs({ limit }): Promise<AdapterResult> {
    const list = companies();
    const perBoard = Math.max(4, Math.ceil(limit / Math.max(1, list.length)));
    const jobs: AdapterResult['jobs'] = [];
    let complete = list.length > 0;
    let truncated = false;
    const errors: string[] = [];
    const token = process.env.RECRUITEE_API_TOKEN?.trim();

    for (const company of list) {
      try {
        const headers: Record<string, string> = { Accept: 'application/json', 'User-Agent': USER_AGENT };
        if (token) headers['X-Careers-Sites-Token'] = token;
        const res = await fetch(`https://${company}.recruitee.com/api/offers/`, {
          headers,
          signal: AbortSignal.timeout(30000),
          cache: 'no-store',
        });
        if (!res.ok) {
          throw new Error(
            res.status === 401 || res.status === 403
              ? `HTTP ${res.status} (site requires a careers-site token; set RECRUITEE_API_TOKEN)`
              : `HTTP ${res.status}`,
          );
        }
        const data = (await res.json()) as RecruiteeResponse;
        const offers = (Array.isArray(data.offers) ? data.offers : []).filter((o) => o && o.title && (!o.status || o.status === 'published'));
        if (offers.length > perBoard) truncated = true;
        const now = Date.now();
        for (const offer of offers.slice(0, perBoard)) {
          const closeAt = parseDateSafe(offer.close_at);
          if (closeAt && closeAt.getTime() < now) continue;
          const id = offer.id != null ? String(offer.id) : offer.slug;
          if (!id) continue;
          const fallbackUrl = `https://${company}.recruitee.com/o/${encodeURIComponent(offer.slug || id)}`;
          const sourceUrl = safeUrl(offer.careers_url, fallbackUrl);
          if (!sourceUrl) continue;
          const applicationUrl = safeUrl(offer.careers_apply_url, sourceUrl);
          const companyName = offer.company_name || company.charAt(0).toUpperCase() + company.slice(1);
          const location =
            offer.location ||
            [offer.city, offer.state_name, offer.country].filter(Boolean).join(', ') ||
            (offer.remote ? 'Remote' : 'Location not specified');
          const description = [htmlToText(offer.description || ''), htmlToText(offer.requirements || '')].filter(Boolean).join('\n\n');
          const salaryMin = toAmount(offer.salary?.min);
          const salaryMax = toAmount(offer.salary?.max);
          const hasSalary = salaryMin != null || salaryMax != null;
          jobs.push(
            normalizeJob({
              source: 'recruitee',
              sourceName: `Recruitee · ${companyName}`,
              sourceId: `${company}:${id}`,
              sourceUrl,
              applicationUrl,
              title: offer.title || '',
              companyName,
              description,
              location,
              tags: [offer.department, offer.category_code, offer.employment_type_code].filter(Boolean).map((t) => String(t).replace(/_/g, ' ')) as string[],
              department: offer.department || '',
              categoryHint: offer.department || offer.category_code || '',
              employmentTypeHint: `${offer.employment_type_code || ''} ${offer.employment_type || ''}`.trim(),
              workplaceHint: offer.remote ? 'remote' : offer.hybrid ? 'hybrid' : offer.on_site ? 'onsite' : '',
              remoteHint: offer.remote === true,
              salaryMin: hasSalary ? salaryMin : null,
              salaryMax: hasSalary ? salaryMax : null,
              salaryCurrency: hasSalary ? offer.salary?.currency || null : null,
              salaryPeriod: hasSalary ? toPeriod(offer.salary?.period) : null,
              postedAt: parseDateSafe(offer.published_at),
              expiresAt: closeAt,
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
