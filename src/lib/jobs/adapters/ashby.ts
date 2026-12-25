import type { AdapterResult, JobSourceAdapter } from './types';
import { envList, fetchJson, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';
import { htmlToText } from '@/lib/utils';

interface AshbyJob {
  id: string;
  title: string;
  department?: string;
  team?: string;
  employmentType?: string;
  location?: string;
  publishedAt?: string;
  isListed?: boolean;
  isRemote?: boolean;
  workplaceType?: string;
  jobUrl?: string;
  applyUrl?: string;
  descriptionHtml?: string;
  descriptionPlain?: string;
  compensation?: {
    compensationTierSummary?: string | null;
    summaryComponents?: Array<{
      compensationType?: string;
      interval?: string;
      currencyCode?: string | null;
      minValue?: number | null;
      maxValue?: number | null;
    }>;
  };
}

/** Public Ashby job-board API for company career sites. */
export const ashbyAdapter: JobSourceAdapter = {
  id: 'ashby',
  name: 'Ashby company career sites',
  category: 'Employer career sites',
  description: 'Official job-board feeds for companies using Ashby. Configure boards with ASHBY_BOARDS.',
  homepage: 'https://www.ashbyhq.com',
  requiredEnv: [],
  isConfigured: () => envList('ASHBY_BOARDS', ['linear', 'replit', 'ramp']).length > 0,
  async fetchJobs({ limit }): Promise<AdapterResult> {
    const boards = envList('ASHBY_BOARDS', ['linear', 'replit', 'ramp']);
    const perBoard = Math.max(4, Math.ceil(limit / Math.max(1, boards.length)));
    const jobs: AdapterResult['jobs'] = [];
    let complete = true;
    const errors: string[] = [];
    for (const board of boards) {
      try {
        const data = await fetchJson<{ jobs?: AshbyJob[] }>(
          `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}?includeCompensation=true`,
          {},
          30000,
        );
        const rows = (data.jobs ?? []).filter((j) => j.isListed !== false).slice().sort((a, b) => {
          const da = parseDateSafe(a.publishedAt)?.getTime() ?? 0;
          const db = parseDateSafe(b.publishedAt)?.getTime() ?? 0;
          return db - da;
        });
        if (rows.length > perBoard) complete = false;
        for (const job of rows.slice(0, perBoard)) {
          const sourceUrl = safeUrl(job.jobUrl);
          const applicationUrl = safeUrl(job.applyUrl, sourceUrl);
          if (!sourceUrl) continue;
          const comp = job.compensation?.summaryComponents?.find((c) => /salary/i.test(c.compensationType || '') && (c.minValue || c.maxValue));
          const period = /hour/i.test(comp?.interval || '') ? 'HOUR' : /month/i.test(comp?.interval || '') ? 'MONTH' : 'YEAR';
          const company = board.charAt(0).toUpperCase() + board.slice(1);
          jobs.push(
            normalizeJob({
              source: 'ashby',
              sourceName: `Ashby · ${company}`,
              sourceId: `${board}:${job.id}`,
              sourceUrl,
              applicationUrl,
              title: job.title,
              companyName: company,
              description: job.descriptionPlain || htmlToText(job.descriptionHtml || ''),
              location: job.location || (job.isRemote ? 'Remote' : 'Location not specified'),
              tags: [job.department, job.team].filter(Boolean) as string[],
              department: job.department || '',
              categoryHint: job.team || job.department || '',
              employmentTypeHint: job.employmentType || '',
              workplaceHint: job.workplaceType || '',
              remoteHint: job.isRemote === true,
              salaryMin: comp?.minValue ?? null,
              salaryMax: comp?.maxValue ?? null,
              salaryCurrency: comp?.currencyCode ?? null,
              salaryPeriod: comp ? period : null,
              salaryRaw: !comp?.minValue && !comp?.maxValue ? job.compensation?.compensationTierSummary ?? null : null,
              postedAt: parseDateSafe(job.publishedAt),
            }),
          );
        }
      } catch (error) {
        complete = false;
        errors.push(`${board}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return {
      jobs: jobs.slice(0, limit),
      complete,
      note: errors.length ? `Some boards failed: ${errors.join('; ')}` : complete ? undefined : 'Newest postings per board; old listings are not auto-closed.',
    };
  },
};
