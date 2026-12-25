import { NextRequest } from 'next/server';
import { z } from 'zod';
import { errorResponse, jsonOk, parseJson, requireApiUser, verifySameOrigin } from '@/lib/api';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { followCompany, listCompanyFollows, unfollowCompany } from '@/lib/company-follows';

const followSchema = z.object({
  companyName: z.string().trim().min(1, 'Company name is required.').max(160, 'Company name is too long.'),
});

async function requireFollower() {
  const user = await requireApiUser();
  if (user.role === 'EMPLOYER') {
    throw new ApiError(403, 'Company follows are available for job seeker accounts.', 'FORBIDDEN');
  }
  return user;
}

export async function GET() {
  try {
    const user = await requireFollower();
    const follows = await listCompanyFollows(user.id);
    return jsonOk({ follows }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireFollower();
    await enforceRateLimit('company-follow', user.id, 60, 3600);
    const data = await parseJson(req, followSchema);
    const follow = await followCompany(user.id, data.companyName);
    return jsonOk({ ok: true, follow, followed: true }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireFollower();
    const data = await parseJson(req, followSchema);
    await unfollowCompany(user.id, data.companyName);
    return jsonOk({ ok: true, followed: false });
  } catch (error) {
    return errorResponse(error);
  }
}
