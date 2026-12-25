import { NextRequest } from 'next/server';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { requireApiCompany } from '@/lib/employer';
import { enforceRateLimit } from '@/lib/rate-limit';
import {
  getReviewableCompanyApplication,
  listScorecardsForApplication,
  scorecardInputSchema,
  scorecardToJson,
  upsertScorecard,
} from '@/lib/scorecards';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const user = await requireApiRole(['EMPLOYER']);
    const company = await requireApiCompany(user);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'application id');
    await getReviewableCompanyApplication(id, company.id);
    const scorecards = await listScorecardsForApplication(id, user.id);
    const mine = scorecards.find((c) => c.isMine) ?? null;
    return jsonOk({ scorecards, mine }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('employer-scorecard', user.id, 600, 3600);
    const company = await requireApiCompany(user);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'application id');
    const data = await parseJson(req, scorecardInputSchema);
    await getReviewableCompanyApplication(id, company.id);
    const saved = await upsertScorecard(id, user.id, data);
    await logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'employer.scorecard_save',
      targetType: 'application',
      targetId: id,
      details: { rating: data.rating, recommendation: data.recommendation },
      ip: getClientIp(req),
    });
    return jsonOk({ scorecard: scorecardToJson(saved, user.name || user.email, user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}
