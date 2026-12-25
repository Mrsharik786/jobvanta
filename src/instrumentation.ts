/**
 * Next.js startup hook. Starts the automatic job updater in the Node.js
 * runtime only. It is skipped during production builds and can be turned off
 * with AUTO_UPDATER=off.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NEXT_PHASE === 'phase-production-build' || process.env.npm_lifecycle_event === 'build') return;
  const flag = (process.env.AUTO_UPDATER || '').trim().toLowerCase();
  if (['off', 'false', '0', 'no', 'disabled'].includes(flag)) return;
  try {
    const { startAutoUpdater, updaterIntervalMinutes } = await import('./lib/jobs/updater');
    startAutoUpdater();
    console.log(`[updater] automatic job updater started (every ${updaterIntervalMinutes()} min)`);
  } catch (error) {
    console.error('[updater] could not start automatic job updater', error);
  }
}
