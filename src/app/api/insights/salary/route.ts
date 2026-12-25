import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { errorResponse, getClientIp, jsonOk, requireApiRole } from '@/lib/api';
import { cacheGet, cacheSet } from '@/lib/cache';
import { COUNTRY_OPTIONS } from '@/lib/jobs/search';
import { enforceRateLimit } from '@/lib/rate-limit';
import { computeSalaryInsights, type SalaryInsights } from '@/lib/salary-insights';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiRole(['USER', 'ADMIN']);
    await enforceRateLimit('salary-insights', `${user.id}:${getClientIp(req)}`, 120, 60);
    const sp = new URL(req.url).searchParams;
    const q = (sp.get('q') || '').trim().slice(0, 80);
    const location = (sp.get('location') || '').trim().slice(0, 80);
    const rawCountry = (sp.get('country') || '').trim().toLowerCase();
    const country = COUNTRY_OPTIONS.some((c) => c.value === rawCountry) ? rawCountry : '';

    const cacheKey = `insights:salary:${crypto
      .createHash('sha1')
      .update(JSON.stringify({ q: q.toLowerCase(), location: location.toLowerCase(), country }))
      .digest('hex')
      .slice(0, 20)}`;

    const cached = await cacheGet<SalaryInsights>(cacheKey);
    if (cached) {
      return jsonOk({ insights: cached }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const insights = await computeSalaryInsights({ q, location, country });
    await cacheSet(cacheKey, insights, 300);
    return jsonOk({ insights }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
