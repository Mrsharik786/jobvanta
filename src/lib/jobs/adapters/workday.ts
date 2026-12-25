import https from 'node:https';
import type { AdapterResult, JobSourceAdapter } from './types';
import { envList, parseDateSafe, safeUrl } from './types';
import { normalizeJob } from '../normalize';
import { htmlToText } from '@/lib/utils';

interface WorkdayBoard {
  tenant: string;
  site: string;
  wd: string;
}

interface WorkdayListItem {
  title?: string;
  externalPath?: string;
  locationsText?: string;
  postedOn?: string;
  bulletFields?: string[];
}

interface WorkdayDetail {
  jobPostingInfo?: {
    title?: string;
    jobDescription?: string;
    location?: string;
    additionalLocations?: string[];
    startDate?: string;
    timeType?: string;
    jobReqId?: string;
    externalUrl?: string;
  };
  hiringOrganization?: { name?: string };
}

const DEFAULT_BOARDS = 'nvidia|NVIDIAExternalCareerSite|wd5';
const USER_AGENT = 'JOBVANTA/1.0 (job discovery)';

function parseBoards(): WorkdayBoard[] {
  const out: WorkdayBoard[] = [];
  for (const raw of envList('WORKDAY_BOARDS', [DEFAULT_BOARDS])) {
    const parts = raw.split(/[|:]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const tenant = parts[0]!.toLowerCase();
    const site = parts[1]!;
    const wd = (parts[2] || 'wd1').toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(tenant)) continue;
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(site)) continue;
    if (!/^wd[0-9]{1,4}$/.test(wd)) continue;
    if (!out.some((b) => b.tenant === tenant && b.site === site)) out.push({ tenant, site, wd });
  }
  return out;
}

function originFor(board: WorkdayBoard): string {
  return `https://${board.tenant}.${board.wd}.myworkdayjobs.com`;
}

function cxsBase(board: WorkdayBoard): string {
  return `${originFor(board)}/wday/cxs/${board.tenant}/${encodeURIComponent(board.site)}`;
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
 * Workday's Cloudflare edge rejects Node's built-in fetch client (HTTP 429)
 * while accepting the standard https client, so this adapter uses node:https.
 */
function requestJson<T>(url: string, options?: { method?: 'GET' | 'POST'; body?: string; timeoutMs?: number }): Promise<{ status: number; data: T | null }> {
  return new Promise((resolve, reject) => {
    let target: URL;
    try {
      target = new URL(url);
    } catch {
      reject(new Error('Invalid Workday URL'));
      return;
    }
    if (target.protocol !== 'https:') {
      reject(new Error('Workday requests must use HTTPS'));
      return;
    }
    const body = options?.body;
    const headers: Record<string, string | number> = { Accept: 'application/json', 'User-Agent': USER_AGENT };
    if (body) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(body);
    }
    const req = https.request(
      target,
      { method: options?.method || 'GET', headers, timeout: options?.timeoutMs ?? 20000 },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status < 200 || status >= 300) {
          res.resume();
          resolve({ status, data: null });
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > 4_000_000) {
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          try {
            resolve({ status, data: JSON.parse(Buffer.concat(chunks).toString('utf8')) as T });
          } catch {
            resolve({ status, data: null });
          }
        });
        res.on('error', reject);
      },
    );
    req.on('timeout', () => req.destroy(new Error('Request timed out')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function fetchDetail(base: string, externalPath: string): Promise<WorkdayDetail | null> {
  try {
    const path = externalPath.startsWith('/') ? externalPath : `/${externalPath}`;
    const result = await requestJson<WorkdayDetail>(`${base}${encodeURI(path)}`, { timeoutMs: 15000 });
    return result.data;
  } catch {
    return null;
  }
}

/**
 * Public Workday job-board API (CXS) used by company career sites. Each tenant
 * and site is set in WORKDAY_BOARDS as `tenant|site|wdN`, for example
 * `nvidia|NVIDIAExternalCareerSite|wd5`. Listings link to the employer's own
 * Workday posting and application page.
 */
export const workdayAdapter: JobSourceAdapter = {
  id: 'workday',
  name: 'Workday company career sites',
  category: 'Employer career sites',
  description:
    'Official job-board feeds for companies that use Workday. Configure boards with WORKDAY_BOARDS as tenant|site|wdN entries (for example nvidia|NVIDIAExternalCareerSite|wd5).',
  homepage: 'https://www.workday.com',
  requiredEnv: [],
  isConfigured: () => parseBoards().length > 0,
  async fetchJobs({ limit }): Promise<AdapterResult> {
    const boards = parseBoards();
    const perBoard = Math.max(4, Math.ceil(limit / Math.max(1, boards.length)));
    const jobs: AdapterResult['jobs'] = [];
    let complete = boards.length > 0;
    let truncated = false;
    const errors: string[] = [];

    for (const board of boards) {
      const label = `${board.tenant}/${board.site}`;
      try {
        const base = cxsBase(board);
        const listBody = JSON.stringify({ appliedFacets: {}, limit: perBoard, offset: 0, searchText: '' });
        let result = await requestJson<{ total?: number; jobPostings?: WorkdayListItem[] }>(`${base}/jobs`, { method: 'POST', body: listBody, timeoutMs: 30000 });
        if (result.status === 429) {
          // Workday's edge occasionally throttles a single burst; retry once after a short pause.
          await new Promise((resolve) => setTimeout(resolve, 2500));
          result = await requestJson<{ total?: number; jobPostings?: WorkdayListItem[] }>(`${base}/jobs`, { method: 'POST', body: listBody, timeoutMs: 30000 });
        }
        if (result.status === 429) throw new Error('HTTP 429 (Workday rate limit; try again later)');
        if (!result.data) throw new Error(`HTTP ${result.status || 'error'}`);
        const data = result.data;
        const rows = (data.jobPostings ?? []).filter((p) => p.externalPath && p.title);
        const taken = rows.slice(0, perBoard);
        if (typeof data.total === 'number') {
          if (data.total > taken.length) truncated = true;
        } else if (rows.length > taken.length || rows.length >= perBoard) {
          truncated = true;
        }

        const enriched = await mapLimit(taken, 5, async (posting) => {
          const exPath = posting.externalPath!.startsWith('/') ? posting.externalPath! : `/${posting.externalPath!}`;
          return { posting, exPath, detail: await fetchDetail(base, exPath) };
        });

        for (const { posting, exPath, detail } of enriched) {
          const info = detail?.jobPostingInfo;
          const title = (info?.title || posting.title || '').trim();
          if (!title) continue;
          const fallbackUrl = `${originFor(board)}/${encodeURIComponent(board.site)}${encodeURI(exPath)}`;
          const sourceUrl = safeUrl(info?.externalUrl, fallbackUrl);
          if (!sourceUrl) continue;
          const location = info?.location || posting.locationsText || 'Location not specified';
          const companyName = detail?.hiringOrganization?.name || board.tenant.charAt(0).toUpperCase() + board.tenant.slice(1);
          const reqId = info?.jobReqId || posting.bulletFields?.[0];
          jobs.push(
            normalizeJob({
              source: 'workday',
              sourceName: `Workday · ${companyName}`,
              sourceId: `${board.tenant}:${board.site}:${reqId || exPath}`,
              sourceUrl,
              applicationUrl: sourceUrl,
              title,
              companyName,
              description: htmlToText(info?.jobDescription || ''),
              location,
              employmentTypeHint: info?.timeType || '',
              postedAt: parseDateSafe(info?.startDate),
            }),
          );
        }
      } catch (error) {
        complete = false;
        errors.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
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
