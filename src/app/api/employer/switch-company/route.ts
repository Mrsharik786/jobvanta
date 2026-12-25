import { NextRequest } from 'next/server';
import { z } from 'zod';
import { errorResponse, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { COMPANY_COOKIE, listAccessibleCompanies } from '@/lib/employer';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';

const switchSchema = z.object({
  companyId: z
    .string()
    .trim()
    .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Choose a valid company workspace.'),
});

/** Switch which company workspace an employer account is working in. */
export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('employer-switch-company', user.id, 60, 3600);
    const { companyId } = await parseJson(req, switchSchema);
    const companies = await listAccessibleCompanies(user.id);
    const target = companies.find((c) => c.id === companyId);
    if (!target) throw new ApiError(403, 'You do not have access to that company workspace.', 'FORBIDDEN');

    const res = jsonOk({ ok: true, companyId, companyName: target.name, role: target.role });
    res.cookies.set(COMPANY_COOKIE, companyId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production' && !process.env.ALLOW_INSECURE_COOKIES,
      path: '/',
      maxAge: 30 * 24 * 60 * 60,
    });
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}
