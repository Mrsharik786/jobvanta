import type { JobSourceAdapter } from './types';
import { arbeitnowAdapter } from './arbeitnow';
import { greenhouseAdapter } from './greenhouse';
import { ashbyAdapter } from './ashby';
import { leverAdapter } from './lever';
import { adzunaAdapter, usajobsAdapter } from './optional';

/**
 * Adapter registry. Add a new source by implementing JobSourceAdapter and
 * registering it here. LinkedIn and Indeed do not offer an open public jobs API
 * for this use case, so JOBVANTA does not scrape them. A licensed partner feed
 * can be added through the same interface when access is granted.
 */
export const JOB_ADAPTERS: JobSourceAdapter[] = [
  greenhouseAdapter,
  ashbyAdapter,
  leverAdapter,
  arbeitnowAdapter,
  adzunaAdapter,
  usajobsAdapter,
];

export function getAdapter(id: string): JobSourceAdapter | undefined {
  return JOB_ADAPTERS.find((a) => a.id === id);
}

export function listAdapterInfo() {
  return JOB_ADAPTERS.map((a) => ({
    id: a.id,
    name: a.name,
    category: a.category,
    description: a.description,
    homepage: a.homepage,
    requiredEnv: a.requiredEnv,
    configured: a.isConfigured(),
  }));
}

export type { JobSourceAdapter, AdapterResult, AdapterContext } from './types';
