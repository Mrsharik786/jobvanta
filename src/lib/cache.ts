type Entry = { value: unknown; expiresAt: number };

const store = new Map<string, Entry>();
const MAX_ENTRIES = 500;

function upstashConfigured(): boolean {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

async function upstash(command: string[]): Promise<unknown> {
  const base = process.env.UPSTASH_REDIS_REST_URL!.replace(/\/$/, '');
  const res = await fetch(base, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(2500),
  });
  if (!res.ok) throw new Error(`Cache request failed: ${res.status}`);
  const data = (await res.json()) as { result?: unknown };
  return data.result;
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (upstashConfigured()) {
    try {
      const raw = await upstash(['GET', `jobvanta:${key}`]);
      if (typeof raw === 'string') return JSON.parse(raw) as T;
      return null;
    } catch {
      // Fall through to the in-process cache when the external cache is unreachable.
    }
  }
  const hit = store.get(key);
  if (!hit) return null;
  if (hit.expiresAt < Date.now()) {
    store.delete(key);
    return null;
  }
  return hit.value as T;
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  if (upstashConfigured()) {
    try {
      await upstash(['SET', `jobvanta:${key}`, JSON.stringify(value), 'EX', String(ttlSeconds)]);
    } catch {
      // Ignore external cache failures; the app still works.
    }
  }
  if (store.size >= MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest) store.delete(oldest);
  }
  store.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

export function cacheDeletePrefix(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

export function invalidateSearchCache(): void {
  cacheDeletePrefix('jobs:');
  cacheDeletePrefix('feed:');
  cacheDeletePrefix('facets:');
  cacheDeletePrefix('nomad:');
}
