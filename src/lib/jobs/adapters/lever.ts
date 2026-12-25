import type { AdapterResult, JobSourceAdapter } from './types';
import { envList, fetchJson, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';
import { htmlToText } from '@/lib/utils';

interface LeverPosting {
  id: string;
  text: string;
  hostedUrl?: string;
  applyUrl?: string;
  createdAt?: number;
  country?: string;
  workplaceType?: string;
  descriptionPlain?: string;
  description?: string;
  openingPlain?: string;
  additionalPlain?: string;
  categories?: { commitment?: string; department?: string; location?: string; team?: string; allLocations?: string[] };
  lists?: Array<{ text?: string; content?: string }>;
  salaryRange?: { min?: number; max?: number; currency?: string; interval?: string } | null;
}

/** Public Lever postings API for company career sites. */
export const leverAdapter: JobSourceAdapter = {
  id: 'lever',
  name: 'Lever company career sites',
  category: 'Employer career sites',
  description: 'Official job feeds for companies using Lever. Configure boards with LEVER_BOARDS.',
  homepage: 'https://www.lever.co',
  requiredEnv: [],
  isConfigured: () => envList('LEVER_BOARDS', ['outreach']).length > 0,
  async fetchJobs({ limit }): Promise<AdapterResult> {
    const boards = envList('LEVER_BOARDS', ['outreach']);
    const perBoard = Math.max(4, Math.ceil(limit / Math.max(1, boards.length)));
    const jobs: AdapterResult['jobs'] = [];
    let complete = true;
    const errors: string[] = [];
    for (const board of boards) {
      try {
        const data = await fetchJson<LeverPosting[]>(`https://api.lever.co/v0/postings/${encodeURIComponent(board)}?mode=json`, {}, 30000);
        const rows = Array.isArray(data) ? data : [];
        if (rows.length > perBoard) complete = false;
        for (const job of rows.slice(0, perBoard)) {
          const sourceUrl = safeUrl(job.hostedUrl);
          const applicationUrl = safeUrl(job.applyUrl, sourceUrl);
          if (!sourceUrl) continue;
          const listsText = (job.lists ?? []).map((l) => `${l.text || ''}\n${htmlToText(l.content || '')}`).join('\n');
          const description = [job.openingPlain || '', job.descriptionPlain || htmlToText(job.description || ''), listsText, job.additionalPlain || '']
            .filter(Boolean)
            .join('\n\n');
          const interval = job.salaryRange?.interval || '';
          const period = /hour/i.test(interval) ? 'HOUR' : /month/i.test(interval) ? 'MONTH' : 'YEAR';
          const company = board.charAt(0).toUpperCase() + board.slice(1);
          jobs.push(
            normalizeJob({
              source: 'lever',
              sourceName: `Lever · ${company}`,
              sourceId: `${board}:${job.id}`,
              sourceUrl,
              applicationUrl,
              title: job.text,
              companyName: company,
              description,
              location: job.categories?.location || job.categories?.allLocations?.[0] || 'Location not specified',
              tags: [job.categories?.department, job.categories?.team].filter(Boolean) as string[],
              department: job.categories?.department || '',
              categoryHint: job.categories?.team || job.categories?.department || '',
              employmentTypeHint: job.categories?.commitment || '',
              workplaceHint: job.workplaceType || '',
              remoteHint: /remote/i.test(job.workplaceType || ''),
              salaryMin: job.salaryRange?.min ?? null,
              salaryMax: job.salaryRange?.max ?? null,
              salaryCurrency: job.salaryRange?.currency ?? null,
              salaryPeriod: job.salaryRange ? period : null,
              postedAt: parseDateSafe(job.createdAt),
            }),
          );
        }
      } catch (error) {
        complete = false;
        errors.push(`${board}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return { jobs: jobs.slice(0, limit), complete, note: errors.length ? `Some boards failed: ${errors.join('; ')}` : undefined };
  },
};
