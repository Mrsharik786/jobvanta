import { NextRequest } from 'next/server';
import { ensureUuid, errorResponse, jsonOk, requireApiUser } from '@/lib/api';
import { ApiError } from '@/lib/errors';
import { getCandidateApplication, listSlots, slotToJson } from '@/lib/interview-slots';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const user = await requireApiUser();
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'application id');
    const row = await getCandidateApplication(id, user.id);
    if (!row) throw new ApiError(404, 'Application not found.');
    const slots = await listSlots(id);
    return jsonOk({ slots: slots.map(slotToJson) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
