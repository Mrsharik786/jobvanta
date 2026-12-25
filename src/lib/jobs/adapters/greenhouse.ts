import type { AdapterResult, JobSourceAdapter } from './types';
import { envList, fetchJson, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';
import { htmlToText } from '@/lib/utils';

interface GreenhouseJob {
  id: number | string;
  title: string;
  absolute_url: string;
  updated_at?: string;
  first_published?: string;
  location?: { name?: string };
  content?: string;
  company_name?: string;
  departments?: Array<{ name?: string }>;
  metadata?: Array<{ name?: string; value?: string | null }> | null;
  application_deadline?: string | null;
}

/**
 * Public Greenhouse job board API (used by company career sites). Each listing
 * links to the company's own posting and application page.
 */
export const greenhouseAdapter: JobSourceAdapter = {
  id: 'greenhouse',
  name: 'Greenhouse company career sites',
  category: 'Employer career sites',
  description: 'Official job-board feeds for companies that use Greenhouse. Configure boards with GREENHOUSE_BOARDS.',
  homepage: 'https://boards-api.greenhouse.io',
  requiredEnv: [],
  isConfigured: () => envList('GREENHOUSE_BOARDS', ['stripe', 'figma', 'gitlab', 'datadog', 'airbnb']).length > 0,
  async fetchJobs({ limit }): Promise<AdapterResult> {
    const boards = envList('GREENHOUSE_BOARDS', ['stripe', 'figma', 'gitlab', 'datadog', 'airbnb']);
    const perBoard = Math.max(4, Math.ceil(limit / Math.max(1, boards.length)));
    const jobs: AdapterResult['jobs'] = [];
    let complete = true;
    const errors: string[] = [];
    for (const board of boards) {
      try {
        const data = await fetchJson<{ jobs?: GreenhouseJob[] }>(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs?content=true`, {}, 30000);
        const rows = (data.jobs ?? []).slice().sort((a, b) => {
          const da = parseDateSafe(a.first_published || a.updated_at)?.getTime() ?? 0;
          const db = parseDateSafe(b.first_published || b.updated_at)?.getTime() ?? 0;
          return db - da;
        });
        if (rows.length > perBoard) complete = false;
        for (const job of rows.slice(0, perBoard)) {
          const location = job.location?.name || 'Location not specified';
          const content = htmlToText(job.content || '');
          const dept = job.departments?.map((d) => d.name).filter(Boolean).join(', ') || '';
          const company = job.company_name || board.charAt(0).toUpperCase() + board.slice(1);
          const url = safeUrl(job.absolute_url);
          if (!url) continue;
          jobs.push(
            normalizeJob({
              source: 'greenhouse',
              sourceName: `Greenhouse · ${company}`,
              sourceId: `${board}:${job.id}`,
              sourceUrl: url,
              applicationUrl: url,
              title: job.title,
              companyName: company,
              description: content,
              location,
              tags: dept ? dept.split(/,\s*/) : [],
              department: job.departments?.[0]?.name || '',
              categoryHint: dept,
              postedAt: parseDateSafe(job.first_published || job.updated_at),
              expiresAt: parseDateSafe(job.application_deadline),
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
