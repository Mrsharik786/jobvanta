import { ApiError } from './errors';

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

async function upstashIncr(key: string, windowSec: number): Promise<number | null> {
  const base = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!base || !token) return null;
  try {
    const res = await fetch(`${base.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([
        ['INCR', `jobvanta:rl:${key}`],
        ['EXPIRE', `jobvanta:rl:${key}`, windowSec, 'NX'],
      ]),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ result?: number }>;
    return typeof data[0]?.result === 'number' ? data[0].result : null;
  } catch {
    return null;
  }
}

/** Sliding-window rate limiter (in-process, or Upstash Redis when configured). */
export async function enforceRateLimit(namespace: string, identifier: string, limit: number, windowSec: number): Promise<void> {
  const key = `${namespace}:${identifier}`;
  const remote = await upstashIncr(key, windowSec);
  if (remote != null) {
    if (remote > limit) throw new ApiError(429, 'Too many requests. Please wait and try again.');
    return;
  }
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowSec * 1000 });
  } else {
    bucket.count += 1;
    if (bucket.count > limit) {
      throw new ApiError(429, 'Too many requests. Please wait and try again.');
    }
  }
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) {
      if (b.resetAt <= now) buckets.delete(k);
    }
  }
}
