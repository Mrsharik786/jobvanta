import type { AdapterResult, JobSourceAdapter } from './types';
import { fetchJson, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';
import { htmlToText } from '@/lib/utils';

export interface RemoteOkJob {
  id?: string | number;
  slug?: string;
  date?: string;
  company?: string;
  position?: string;
  tags?: string[];
  description?: string;
  location?: string;
  salary_min?: number;
  salary_max?: number;
  apply_url?: string;
  url?: string;
}

function validSalary(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : null;
}

/** Convert Remote OK API rows into normalized remote listings. The first row is a legal notice and is skipped. */
export function parseRemoteOkJobs(rows: RemoteOkJob[], limit: number): AdapterResult['jobs'] {
  const jobs: AdapterResult['jobs'] = [];
  for (const job of rows) {
    if (!job || job.id == null || !job.position) continue;
    const url = safeUrl(job.url) || safeUrl(job.apply_url);
    const apply = safeUrl(job.apply_url) || url;
    if (!url || !apply) continue;
    const min = validSalary(job.salary_min);
    const max = validSalary(job.salary_max);
    const salaryCurrency = min || max ? 'USD' : null;
    const salaryPeriod = min || max ? 'YEAR' : null;
    jobs.push(
      normalizeJob({
        source: 'remoteok',
        sourceName: 'Remote OK',
        sourceId: String(job.id),
        sourceUrl: url,
        applicationUrl: apply,
        title: job.position,
        companyName: job.company || 'Company not specified',
        description: htmlToText(job.description || ''),
        location: (job.location || '').trim() || 'Remote',
        tags: job.tags ?? [],
        employmentTypeHint: (job.tags ?? []).join(' '),
        salaryMin: min,
        salaryMax: max,
        salaryCurrency,
        salaryPeriod,
        postedAt: parseDateSafe(job.date),
        remoteHint: true,
        workplaceHint: 'remote',
      }),
    );
    if (jobs.length >= limit) break;
  }
  return jobs;
}

/** Remote OK public API. Remote OK asks sites to name it as the source and link back to its listing. */
export const remoteOkAdapter: JobSourceAdapter = {
  id: 'remoteok',
  name: 'Remote OK',
  category: 'Remote-first job board',
  description: 'Remote-only jobs from companies hiring worldwide and by region. Every listing links back to Remote OK.',
  homepage: 'https://remoteok.com',
  requiredEnv: [],
  isConfigured: () => true,
  async fetchJobs({ limit }): Promise<AdapterResult> {
    const data = await fetchJson<RemoteOkJob[]>('https://remoteok.com/api', {}, 30000);
    const jobs = parseRemoteOkJobs(Array.isArray(data) ? data : [], Math.max(1, limit));
    return { jobs, complete: false, note: 'Latest Remote OK listings; older listings are not auto-closed.' };
  },
};
