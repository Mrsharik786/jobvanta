import type { NormalizedJob } from '@/lib/types';

export interface AdapterContext {
  limit: number;
}

export interface AdapterResult {
  jobs: NormalizedJob[];
  /** True only when the adapter saw every currently open posting, so missing jobs can be closed safely. */
  complete: boolean;
  note?: string;
}

export interface JobSourceAdapter {
  id: string;
  name: string;
  category: string;
  description: string;
  homepage: string;
  requiredEnv: string[];
  isConfigured: () => boolean;
  fetchJobs: (ctx: AdapterContext) => Promise<AdapterResult>;
}

export async function fetchJson<T>(url: string, headers: Record<string, string> = {}, timeoutMs = 25000): Promise<T> {
  const contact = process.env.USAJOBS_EMAIL || process.env.ADMIN_EMAIL || 'contact@jobvanta.local';
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': `JOBVANTA/1.0 (job discovery; contact: ${contact})`,
      ...headers,
    },
    signal: AbortSignal.timeout(timeoutMs),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`${url} returned HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function fetchText(url: string, headers: Record<string, string> = {}, timeoutMs = 25000): Promise<string> {
  const contact = process.env.USAJOBS_EMAIL || process.env.ADMIN_EMAIL || 'contact@jobvanta.local';
  const res = await fetch(url, {
    headers: {
      Accept: 'application/rss+xml, application/xml, text/xml, text/plain, */*',
      'User-Agent': `JOBVANTA/1.0 (job discovery; contact: ${contact})`,
      ...headers,
    },
    signal: AbortSignal.timeout(timeoutMs),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`${url} returned HTTP ${res.status}`);
  return await res.text();
}

export function safeUrl(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return fallback;
    return url.toString();
  } catch {
    return fallback;
  }
}

export function parseDateSafe(value: unknown): Date | null {
  if (!value) return null;
  if (typeof value === 'number') {
    const ms = value < 10_000_000_000 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function envList(name: string, fallback: string[]): string[] {
  const value = process.env[name];
  if (value == null) return fallback;
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}
