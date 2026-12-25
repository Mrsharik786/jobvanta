import type { AdapterResult, JobSourceAdapter } from './types';
import { fetchJson, parseDateSafe, safeUrl } from './types';
import { normalizeJob, normalizePeriod } from '../normalize';
import type { ExperienceLevel } from '@/lib/types';
import { htmlToText } from '@/lib/utils';

export interface HimalayasJob {
  title?: string;
  companyName?: string;
  employmentType?: string;
  minSalary?: number | null;
  maxSalary?: number | null;
  salaryPeriod?: string | null;
  seniority?: string[];
  currency?: string | null;
  locationRestrictions?: string[];
  categories?: string[];
  parentCategories?: string[];
  description?: string;
  excerpt?: string;
  pubDate?: number | string;
  expiryDate?: number | string;
  applicationLink?: string;
  guid?: string;
}

interface HimalayasResponse {
  jobs?: HimalayasJob[];
}

const SENIORITY_MAP: Record<string, ExperienceLevel> = {
  'entry-level': 'ENTRY',
  'junior': 'ENTRY',
  'mid-level': 'MID',
  'senior': 'SENIOR',
  'lead': 'LEAD',
  'leadership': 'LEAD',
  'director': 'EXECUTIVE',
  'executive': 'EXECUTIVE',
  'c-level': 'EXECUTIVE',
};

function seniorityHint(values: string[] | undefined): ExperienceLevel | null {
  for (const value of values ?? []) {
    const mapped = SENIORITY_MAP[value.trim().toLowerCase()];
    if (mapped) return mapped;
  }
  return null;
}

function restrictionLabel(values: string[] | undefined): string {
  const list = (values ?? []).map((v) => v.trim()).filter(Boolean);
  if (list.length === 0) return 'Remote';
  if (list.length > 4) return `${list.slice(0, 4).join(', ')} +${list.length - 4} more`;
  return list.join(', ');
}

/** Convert Himalayas API rows into normalized remote listings. */
export function parseHimalayasJobs(rows: HimalayasJob[], limit: number): AdapterResult['jobs'] {
  const jobs: AdapterResult['jobs'] = [];
  for (const job of rows) {
    if (!job.title) continue;
    const sourceUrl = safeUrl(job.guid) || safeUrl(job.applicationLink);
    const applicationUrl = safeUrl(job.applicationLink, sourceUrl);
    if (!sourceUrl || !applicationUrl) continue;
    const sourceId = String(job.guid || applicationUrl);
    const min = typeof job.minSalary === 'number' && Number.isFinite(job.minSalary) && job.minSalary > 0 ? job.minSalary : null;
    const max = typeof job.maxSalary === 'number' && Number.isFinite(job.maxSalary) && job.maxSalary > 0 ? job.maxSalary : null;
    const categories = [...(job.parentCategories ?? []), ...(job.categories ?? [])]
      .map((c) => c.replace(/-/g, ' ').trim())
      .filter(Boolean);
    jobs.push(
      normalizeJob({
        source: 'himalayas',
        sourceName: 'Himalayas',
        sourceId,
        sourceUrl,
        applicationUrl,
        title: job.title,
        companyName: job.companyName || 'Company not specified',
        description: htmlToText(job.description || job.excerpt || ''),
        location: restrictionLabel(job.locationRestrictions),
        tags: Array.from(new Set(categories)),
        categoryHint: categories[0] || '',
        employmentTypeHint: job.employmentType || '',
        experienceHint: seniorityHint(job.seniority),
        salaryMin: min,
        salaryMax: max,
        salaryCurrency: job.currency || null,
        salaryPeriod: job.salaryPeriod ? normalizePeriod(job.salaryPeriod) : null,
        postedAt: parseDateSafe(job.pubDate),
        expiresAt: parseDateSafe(job.expiryDate),
        remoteHint: true,
        workplaceHint: 'remote',
      }),
    );
    if (jobs.length >= limit) break;
  }
  return jobs;
}

/** Himalayas public API. Restrictions are shown as written on each listing. */
export const himalayasAdapter: JobSourceAdapter = {
  id: 'himalayas',
  name: 'Himalayas',
  category: 'Remote-first job board',
  description: 'Remote-only jobs with stated location restrictions, pay ranges, and seniority. Every listing links back to Himalayas.',
  homepage: 'https://himalayas.app',
  requiredEnv: [],
  isConfigured: () => true,
  async fetchJobs({ limit }): Promise<AdapterResult> {
    const capped = Math.min(100, Math.max(1, limit));
    const data = await fetchJson<HimalayasResponse>(`https://himalayas.app/jobs/api?limit=${capped}`, {}, 30000);
    const jobs = parseHimalayasJobs(data.jobs ?? [], capped);
    return { jobs, complete: false, note: 'Latest Himalayas listings; older listings are not auto-closed.' };
  },
};
