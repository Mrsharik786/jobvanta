import { NextRequest } from 'next/server';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { requireApiCompany } from '@/lib/employer';
import { ApiError } from '@/lib/errors';
import { cancelInterviewSlot, employerSlotActionSchema, getCompanyApplication, slotToJson } from '@/lib/interview-slots';
import { enforceRateLimit } from '@/lib/rate-limit';

type Ctx = { params: Promise<{ id: string; slotId: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('interview-slot-update', user.id, 240, 3600);
    const company = await requireApiCompany(user);
    const { id: rawId, slotId: rawSlotId } = await params;
    const id = ensureUuid(rawId, 'application id');
    const slotId = ensureUuid(rawSlotId, 'interview time id');
    await parseJson(req, employerSlotActionSchema);
    const row = await getCompanyApplication(id, company);
    if (!row) throw new ApiError(404, 'Application not found.');
    const slot = await cancelInterviewSlot({
      app: row.app,
      job: row.job,
      candidate: row.candidate,
      company,
      slotId,
    });
    await logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'interview_slot.cancel',
      targetType: 'application',
      targetId: id,
      details: { slotId: slot.id },
      ip: getClientIp(req),
    });
    return jsonOk({ slot: slotToJson(slot) });
  } catch (error) {
    return errorResponse(error);
  }
}
