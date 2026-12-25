import type { JobSourceAdapter } from './types';
import { arbeitnowAdapter } from './arbeitnow';
import { remoteOkAdapter } from './remoteok';
import { himalayasAdapter } from './himalayas';
import { weWorkRemotelyAdapter } from './weworkremotely';
import { greenhouseAdapter } from './greenhouse';
import { ashbyAdapter } from './ashby';
import { leverAdapter } from './lever';
import { adzunaAdapter, usajobsAdapter } from './optional';
import { workdayAdapter } from './workday';
import { smartRecruitersAdapter } from './smartrecruiters';
import { workableAdapter } from './workable';
import { recruiteeAdapter } from './recruitee';
import { personioAdapter } from './personio';
import { teamtailorAdapter } from './teamtailor';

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
  workdayAdapter,
  smartRecruitersAdapter,
  workableAdapter,
  recruiteeAdapter,
  personioAdapter,
  teamtailorAdapter,
  arbeitnowAdapter,
  remoteOkAdapter,
  himalayasAdapter,
  weWorkRemotelyAdapter,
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
