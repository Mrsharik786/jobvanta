import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());
import { runDiscovery } from '../src/lib/jobs/discover';

async function main() {
  const source = process.argv[2] || 'all';
  console.log(`Starting job discovery (source: ${source})...`);
  const summary = await runDiscovery({ source, trigger: 'cli' });
  console.log(JSON.stringify(summary, null, 2));
  if (summary.results.every((r) => r.status !== 'SUCCESS')) {
    process.exitCode = 1;
  }
}

main()
  .then(() => process.exit(process.exitCode || 0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
