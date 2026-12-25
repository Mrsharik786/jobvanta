import { NextRequest } from 'next/server';
import { errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { listAdapterInfo } from '@/lib/jobs/adapters';
import { getDiscoveryOverview, runDiscovery } from '@/lib/jobs/discover';
import { getUpdaterStatus } from '@/lib/jobs/updater';
import { discoveryRunSchema } from '@/lib/schemas';

export const maxDuration = 120;

export async function GET() {
  try {
    await requireApiRole(['ADMIN']);
    const [adapters, overview] = await Promise.all([Promise.resolve(listAdapterInfo()), getDiscoveryOverview()]);
    return jsonOk({ adapters, ...overview, updater: getUpdaterStatus() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const actor = await requireApiRole(['ADMIN']);
    const data = await parseJson(req, discoveryRunSchema);
    const summary = await runDiscovery({ source: data.source || 'all', trigger: 'admin' });
    await logAudit({ actorId: actor.id, actorEmail: actor.email, action: 'admin.discovery_run', targetType: 'discovery', targetId: data.source || 'all', details: { inserted: summary.inserted, updated: summary.updated, skipped: summary.skipped }, ip: getClientIp(req) });
    return jsonOk({ summary, adapters: listAdapterInfo() });
  } catch (error) {
    return errorResponse(error);
  }
}
