import { NextRequest } from 'next/server';
import { errorResponse, jsonOk, parseJson, requireApiUser, verifySameOrigin } from '@/lib/api';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { createSavedSearch, listSavedSearches, savedSearchCreateSchema } from '@/lib/saved-searches';

async function requireSeeker() {
  const user = await requireApiUser();
  if (user.role === 'EMPLOYER') {
    throw new ApiError(403, 'Saved searches are available for job seeker accounts.', 'FORBIDDEN');
  }
  return user;
}

export async function GET() {
  try {
    const user = await requireSeeker();
    const searches = await listSavedSearches(user.id);
    return jsonOk({ searches }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireSeeker();
    await enforceRateLimit('saved-search-save', user.id, 60, 3600);
    const data = await parseJson(req, savedSearchCreateSchema);
    const search = await createSavedSearch(user.id, data);
    return jsonOk({ search }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
