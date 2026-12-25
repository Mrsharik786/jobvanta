import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());
import { getDb } from '../src/db';
import { runDiscovery } from '../src/lib/jobs/discover';
import { getLastDiscoveryFinishedAt, isUpdateDue } from '../src/lib/jobs/updater';
import { runReminderJob } from '../src/lib/notifications';

const envMinutes = Math.min(1440, Math.max(5, Number(process.env.AUTO_UPDATE_INTERVAL_MINUTES) || 20));
const intervalMs = Math.max(60_000, Number(process.env.WORKER_INTERVAL_MS || envMinutes * 60_000));
let stopping = false;

async function tick(label: string) {
  console.log(`[worker] ${label} started at ${new Date().toISOString()}`);
  try {
    // The server or another worker may have just finished a sync. Check the
    // shared database first so two processes do not discover at the same time.
    const lastFinished = await getLastDiscoveryFinishedAt();
    if (!isUpdateDue(lastFinished, Date.now(), intervalMs)) {
      console.log('[worker] discovery skipped: a successful sync finished within the interval');
    } else {
      const summary = await runDiscovery({ source: 'all', trigger: 'worker' });
      console.log(`[worker] discovery done: inserted=${summary.inserted} updated=${summary.updated} closed=${summary.closed} skipped=${summary.skipped}`);
      for (const r of summary.results) {
        console.log(`[worker]   ${r.source}: ${r.status} fetched=${r.fetched} inserted=${r.inserted} closed=${r.closed}${r.error ? ` error=${r.error.slice(0, 180)}` : ''}`);
      }
    }
  } catch (error) {
    console.error('[worker] discovery failed', error);
  }
  try {
    const reminders = await runReminderJob();
    console.log(`[worker] reminders done: deadlines=${reminders.deadlines} interviews=${reminders.interviews} digests=${reminders.digests}`);
  } catch (error) {
    console.error('[worker] reminders failed', error);
  }
}

async function main() {
  await getDb();
  if (!process.env.DATABASE_URL) {
    console.warn('[worker] DATABASE_URL is not set. The worker is using the local embedded database. Do not run it at the same time as `npm run dev`.');
  }
  await tick('initial run');
  while (!stopping) {
    console.log(`[worker] sleeping ${Math.round(intervalMs / 1000)}s`);
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
    if (!stopping) await tick('scheduled run');
  }
}

process.on('SIGINT', () => {
  stopping = true;
  console.log('\n[worker] stopping...');
  process.exit(0);
});
process.on('SIGTERM', () => {
  stopping = true;
  process.exit(0);
});

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
