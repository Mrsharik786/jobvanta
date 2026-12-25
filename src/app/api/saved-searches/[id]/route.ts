import { NextRequest } from 'next/server';
import { ensureUuid, errorResponse, jsonOk, parseJson, requireApiUser, verifySameOrigin } from '@/lib/api';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { deleteSavedSearch, savedSearchUpdateSchema, updateSavedSearch } from '@/lib/saved-searches';

type Ctx = { params: Promise<{ id: string }> };

async function requireSeeker() {
  const user = await requireApiUser();
  if (user.role === 'EMPLOYER') {
    throw new ApiError(403, 'Saved searches are available for job seeker accounts.', 'FORBIDDEN');
  }
  return user;
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireSeeker();
    await enforceRateLimit('saved-search-update', user.id, 240, 3600);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'saved search id');
    const data = await parseJson(req, savedSearchUpdateSchema);
    const search = await updateSavedSearch(user.id, id, data);
    return jsonOk({ search });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireSeeker();
    await enforceRateLimit('saved-search-update', user.id, 240, 3600);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'saved search id');
    await deleteSavedSearch(user.id, id);
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
