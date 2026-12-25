import { NextRequest } from 'next/server';
import { errorResponse, getClientIp, jsonOk } from '@/lib/api';
import { getCurrentUser } from '@/lib/auth';
import { parseJobQuery, searchJobs } from '@/lib/jobs/search';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function GET(req: NextRequest) {
  try {
    await enforceRateLimit('jobs-search', getClientIp(req), 180, 60);
    const user = await getCurrentUser();
    const sp = new URL(req.url).searchParams;
    const params = parseJobQuery(sp);
    const result = await searchJobs(params, user);
    return jsonOk(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
