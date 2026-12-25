import type { AdapterResult, JobSourceAdapter } from './types';
import { fetchJson, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';
import { decodeEntities, htmlToText } from '@/lib/utils';

interface ArbeitnowJob {
  slug: string;
  company_name: string;
  title: string;
  description: string;
  remote?: boolean;
  url: string;
  tags?: string[];
  job_types?: string[];
  location?: string;
  created_at?: number;
}

interface ArbeitnowResponse {
  data: ArbeitnowJob[];
  links?: { next?: string | null };
  meta?: { current_page?: number; last_page?: number };
}

/**
 * Arbeitnow publishes a public job-board API. We cap pages, keep a direct link
 * and name Arbeitnow as the source on every listing.
 */
export const arbeitnowAdapter: JobSourceAdapter = {
  id: 'arbeitnow',
  name: 'Arbeitnow',
  category: 'Public job board',
  description: 'Public job-board API with roles across tech, operations, finance, marketing, and support, mostly based in Germany and Europe.',
  homepage: 'https://www.arbeitnow.com',
  requiredEnv: [],
  isConfigured: () => true,
  async fetchJobs({ limit }): Promise<AdapterResult> {
    const pages = Math.max(1, Math.min(5, Number(process.env.ARBEITNOW_PAGES || 2)));
    const collected: ArbeitnowJob[] = [];
    let complete = true;
    let lastPage = pages;
    for (let page = 1; page <= pages; page++) {
      const data = await fetchJson<ArbeitnowResponse>(`https://www.arbeitnow.com/api/job-board-api?page=${page}`);
      const rows = Array.isArray(data.data) ? data.data : [];
      collected.push(...rows);
      lastPage = data.meta?.last_page ?? pages;
      if (page === pages && (data.links?.next || page < lastPage)) complete = false;
      if (!data.links?.next && !(data.meta && page < lastPage)) {
        if (page < pages) {
          // No more pages exist; the fetch is complete for this source.
          complete = true;
          break;
        }
      }
    }
    const limited = collected.slice(0, limit);
    if (limited.length < collected.length) complete = false;
    const jobs = limited
      .map((job) => {
        const description = htmlToText(decodeEntities(job.description || ''));
        const jobTypes = (job.job_types ?? []).join(' ');
        const isRemote = Boolean(job.remote) || /\bremote\b/i.test(job.location || '');
        return normalizeJob({
          source: 'arbeitnow',
          sourceName: 'Arbeitnow',
          sourceId: String(job.slug),
          sourceUrl: safeUrl(job.url),
          applicationUrl: safeUrl(job.url),
          title: job.title,
          companyName: job.company_name,
          description,
          location: job.location || (job.remote ? 'Remote' : 'Germany'),
          tags: job.tags ?? [],
          categoryHint: job.tags?.[0] || '',
          employmentTypeHint: jobTypes,
          remoteHint: isRemote,
          workplaceHint: isRemote ? 'remote' : null,
          postedAt: parseDateSafe(job.created_at),
        });
      })
      .filter((j) => j.sourceUrl && j.applicationUrl);
    return { jobs, complete, note: complete ? undefined : 'Partial page window; old listings are not auto-closed.' };
  },
};
