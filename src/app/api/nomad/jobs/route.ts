import { NextRequest } from 'next/server';
import { errorResponse, getClientIp, jsonOk } from '@/lib/api';
import { getCurrentUser } from '@/lib/auth';
import { searchJobs } from '@/lib/jobs/search';
import { buildNomadSearchParams, nomadFiltersFromQuery } from '@/lib/nomad';
import { enforceRateLimit } from '@/lib/rate-limit';

/**
 * Remote-only job search for the Nomad Center. Any workplace filter in the
 * request is ignored: results are always limited to remote listings.
 */
export async function GET(req: NextRequest) {
  try {
    await enforceRateLimit('nomad-search', getClientIp(req), 180, 60);
    const user = await getCurrentUser();
    const filters = nomadFiltersFromQuery(new URL(req.url).searchParams);
    const result = await searchJobs(buildNomadSearchParams(filters), user);
    return jsonOk(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
