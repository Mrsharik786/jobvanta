import { NextRequest } from 'next/server';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiUser, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { candidateSlotActionSchema, getCandidateApplication, listSlots, respondToInterviewSlot, slotToJson } from '@/lib/interview-slots';
import { enforceRateLimit } from '@/lib/rate-limit';

type Ctx = { params: Promise<{ id: string; slotId: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    await enforceRateLimit('interview-slot-respond', user.id, 120, 3600);
    const { id: rawId, slotId: rawSlotId } = await params;
    const id = ensureUuid(rawId, 'application id');
    const slotId = ensureUuid(rawSlotId, 'interview time id');
    const data = await parseJson(req, candidateSlotActionSchema);
    const row = await getCandidateApplication(id, user.id);
    if (!row) throw new ApiError(404, 'Application not found.');
    const result = await respondToInterviewSlot({
      app: row.app,
      job: row.job,
      candidate: { id: user.id, name: user.name },
      company: row.company,
      slotId,
      action: data.action,
    });
    const slots = await listSlots(id);
    await logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: data.action === 'ACCEPT' ? 'interview_slot.accept' : 'interview_slot.decline',
      targetType: 'application',
      targetId: id,
      details: { slotId },
      ip: getClientIp(req),
    });
    return jsonOk({
      slot: slotToJson(result.slot),
      slots: slots.map(slotToJson),
      application: {
        id: result.application.id,
        status: result.application.status,
        interviewAt: result.application.interviewAt ? result.application.interviewAt.toISOString() : null,
        updatedAt: result.application.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
