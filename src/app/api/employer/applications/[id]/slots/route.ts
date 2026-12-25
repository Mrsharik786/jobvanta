import { NextRequest } from 'next/server';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { requireApiCompany } from '@/lib/employer';
import { ApiError } from '@/lib/errors';
import { createInterviewSlot, createInterviewSlotSchema, getCompanyApplication, listSlots, slotToJson } from '@/lib/interview-slots';
import { enforceRateLimit } from '@/lib/rate-limit';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const user = await requireApiRole(['EMPLOYER']);
    const company = await requireApiCompany(user);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'application id');
    const row = await getCompanyApplication(id, company);
    if (!row) throw new ApiError(404, 'Application not found.');
    const slots = await listSlots(id);
    return jsonOk({ slots: slots.map(slotToJson) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('interview-slot-create', user.id, 120, 3600);
    const company = await requireApiCompany(user);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'application id');
    const data = await parseJson(req, createInterviewSlotSchema);
    const row = await getCompanyApplication(id, company);
    if (!row) throw new ApiError(404, 'Application not found.');
    const slot = await createInterviewSlot({
      app: row.app,
      job: row.job,
      candidate: row.candidate,
      company,
      employerUserId: user.id,
      data,
    });
    await logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'interview_slot.create',
      targetType: 'application',
      targetId: id,
      details: { slotId: slot.id, startAt: slot.startAt.toISOString(), mode: slot.mode, durationMinutes: slot.durationMinutes },
      ip: getClientIp(req),
    });
    return jsonOk({ slot: slotToJson(slot) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
