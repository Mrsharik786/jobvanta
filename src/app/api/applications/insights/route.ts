import { errorResponse, jsonOk, requireApiRole } from '@/lib/api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { computeTrackerInsights } from '@/lib/tracker-insights';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireApiRole(['USER', 'ADMIN']);
    await enforceRateLimit('tracker-insights', user.id, 120, 60);
    const insights = await computeTrackerInsights(user.id);
    return jsonOk({ insights }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
