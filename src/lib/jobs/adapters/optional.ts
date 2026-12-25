import type { AdapterResult, JobSourceAdapter } from './types';
import { fetchJson, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';

interface AdzunaJob {
  id?: string | number;
  title?: string;
  company?: { display_name?: string };
  location?: { display_name?: string; area?: string[] };
  description?: string;
  redirect_url?: string;
  created?: string;
  contract_time?: string;
  contract_type?: string;
  salary_min?: number;
  salary_max?: number;
  category?: { label?: string };
}

/** Adzuna licensed job-search API. Requires ADZUNA_APP_ID and ADZUNA_APP_KEY. */
export const adzunaAdapter: JobSourceAdapter = {
  id: 'adzuna',
  name: 'Adzuna',
  category: 'Licensed job feed',
  description: 'Licensed aggregator API covering many industries and countries, including retail, hospitality, healthcare, finance and trades.',
  homepage: 'https://developer.adzuna.com',
  requiredEnv: ['ADZUNA_APP_ID', 'ADZUNA_APP_KEY'],
  isConfigured: () => Boolean(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY),
  async fetchJobs({ limit }): Promise<AdapterResult> {
    if (!process.env.ADZUNA_APP_ID || !process.env.ADZUNA_APP_KEY) {
      return { jobs: [], complete: false, note: 'Missing ADZUNA_APP_ID or ADZUNA_APP_KEY.' };
    }
    const country = (process.env.ADZUNA_COUNTRY || 'us').toLowerCase();
    const perPage = Math.min(50, Math.max(1, limit));
    const data = await fetchJson<{ results?: AdzunaJob[] }>(
      `https://api.adzuna.com/v1/api/jobs/${encodeURIComponent(country)}/search/1?app_id=${encodeURIComponent(process.env.ADZUNA_APP_ID)}&app_key=${encodeURIComponent(process.env.ADZUNA_APP_KEY)}&results_per_page=${perPage}&content-type=application/json`,
      {},
      30000,
    );
    const rows = data.results ?? [];
    const jobs: AdapterResult['jobs'] = [];
    for (const job of rows) {
      const url = safeUrl(job.redirect_url);
      if (!url || !job.title) continue;
      jobs.push(
        normalizeJob({
          source: 'adzuna',
          sourceName: 'Adzuna',
          sourceId: String(job.id ?? url),
          sourceUrl: url,
          applicationUrl: url,
          title: job.title,
          companyName: job.company?.display_name || 'Company not specified',
          description: job.description || '',
          location: job.location?.display_name || 'Location not specified',
          tags: [job.category?.label].filter(Boolean) as string[],
          categoryHint: job.category?.label || '',
          employmentTypeHint: [job.contract_time, job.contract_type].filter(Boolean).join(' '),
          salaryMin: job.salary_min ?? null,
          salaryMax: job.salary_max ?? null,
          salaryCurrency: country === 'gb' ? 'GBP' : country === 'au' ? 'AUD' : country === 'ca' ? 'CAD' : country === 'in' ? 'INR' : country === 'de' || country === 'fr' || country === 'nl' ? 'EUR' : 'USD',
          salaryPeriod: 'YEAR',
          postedAt: parseDateSafe(job.created),
        }),
      );
    }
    return { jobs, complete: false, note: 'First page only; old listings are not auto-closed.' };
  },
};

interface UsaJobsItem {
  MatchedObjectDescriptor?: {
    PositionID?: string;
    PositionTitle?: string;
    PositionURI?: string;
    ApplyURI?: string[];
    OrganizationName?: string;
    DepartmentName?: string;
    PositionLocationDisplay?: string;
    PositionLocation?: Array<{ CityName?: string; CountrySubDivisionCode?: string; CountryCode?: string }>;
    PublicationStartDate?: string;
    ApplicationCloseDate?: string;
    PositionRemuneration?: Array<{ MinimumRange?: string; MaximumRange?: string; RateIntervalCode?: string; Description?: string }>;
    JobSummary?: string;
    QualificationSummary?: string;
    PositionSchedule?: Array<{ Name?: string }>;
    PositionOfferingType?: Array<{ Name?: string }>;
    JobCategory?: Array<{ Name?: string }>;
    UserArea?: { Details?: { JobSummary?: string; WhoMayApply?: { Name?: string } } };
  };
}

/** USAJOBS official API. Requires USAJOBS_API_KEY and USAJOBS_EMAIL (used as User-Agent). */
export const usajobsAdapter: JobSourceAdapter = {
  id: 'usajobs',
  name: 'USAJOBS (U.S. federal government)',
  category: 'Government employment',
  description: 'Official U.S. federal job listings with direct application links.',
  homepage: 'https://developer.usajobs.gov',
  requiredEnv: ['USAJOBS_API_KEY', 'USAJOBS_EMAIL'],
  isConfigured: () => Boolean(process.env.USAJOBS_API_KEY && process.env.USAJOBS_EMAIL),
  async fetchJobs({ limit }): Promise<AdapterResult> {
    if (!process.env.USAJOBS_API_KEY || !process.env.USAJOBS_EMAIL) {
      return { jobs: [], complete: false, note: 'Missing USAJOBS_API_KEY or USAJOBS_EMAIL.' };
    }
    const perPage = Math.min(50, Math.max(1, limit));
    const data = await fetchJson<{ SearchResult?: { SearchResultItems?: UsaJobsItem[] } }>(
      `https://data.usajobs.gov/api/search?ResultsPerPage=${perPage}&Page=1&SortField=OpenDate&SortDirection=Desc`,
      { 'Authorization-Key': process.env.USAJOBS_API_KEY, 'User-Agent': process.env.USAJOBS_EMAIL },
      30000,
    );
    const items = data.SearchResult?.SearchResultItems ?? [];
    const jobs: AdapterResult['jobs'] = [];
    for (const item of items) {
      const d = item.MatchedObjectDescriptor;
      if (!d?.PositionTitle) continue;
      const sourceUrl = safeUrl(d.PositionURI);
      const applicationUrl = safeUrl(d.ApplyURI?.[0], sourceUrl);
      if (!sourceUrl) continue;
      const location =
        d.PositionLocationDisplay ||
        (d.PositionLocation ?? [])
          .map((l) => [l.CityName, l.CountrySubDivisionCode || l.CountryCode].filter(Boolean).join(', '))
          .filter(Boolean)
          .slice(0, 3)
          .join('; ') ||
        'United States';
      const pay = d.PositionRemuneration?.[0];
      const min = pay?.MinimumRange ? Number(pay.MinimumRange) : null;
      const max = pay?.MaximumRange ? Number(pay.MaximumRange) : null;
      const interval = (pay?.RateIntervalCode || '').toLowerCase();
      const period = /hour/.test(interval) ? 'HOUR' : /day/.test(interval) ? 'DAY' : /month/.test(interval) ? 'MONTH' : 'YEAR';
      const schedule = (d.PositionSchedule ?? []).map((s) => s.Name).filter(Boolean).join(' ');
      jobs.push(
        normalizeJob({
          source: 'usajobs',
          sourceName: 'USAJOBS · U.S. federal government',
          sourceId: String(d.PositionID ?? sourceUrl),
          sourceUrl,
          applicationUrl,
          title: d.PositionTitle,
          companyName: d.OrganizationName || d.DepartmentName || 'U.S. Federal Government',
          description: [d.JobSummary || d.UserArea?.Details?.JobSummary || '', d.QualificationSummary || ''].filter(Boolean).join('\n\n'),
          location,
          tags: (d.JobCategory ?? []).map((c) => c.Name).filter(Boolean) as string[],
          categoryHint: d.JobCategory?.[0]?.Name || '',
          employmentTypeHint: schedule,
          salaryMin: min && Number.isFinite(min) ? min : null,
          salaryMax: max && Number.isFinite(max) ? max : null,
          salaryCurrency: 'USD',
          salaryPeriod: pay ? period : null,
          salaryRaw: pay?.Description || null,
          postedAt: parseDateSafe(d.PublicationStartDate),
          expiresAt: parseDateSafe(d.ApplicationCloseDate),
        }),
      );
    }
    return { jobs, complete: false, note: 'Newest federal listings; old listings are not auto-closed.' };
  },
};
