import { NextRequest } from 'next/server';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { requireApiCompany } from '@/lib/employer';
import { enforceRateLimit } from '@/lib/rate-limit';
import { getReviewableCompanyApplication, setApplicationShortlisted, shortlistInputSchema } from '@/lib/scorecards';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('employer-shortlist', user.id, 600, 3600);
    const company = await requireApiCompany(user);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'application id');
    const data = await parseJson(req, shortlistInputSchema);
    await getReviewableCompanyApplication(id, company.id);
    const updated = await setApplicationShortlisted(id, company.id, data.shortlisted);
    await logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'employer.application_shortlist',
      targetType: 'application',
      targetId: id,
      details: { shortlisted: data.shortlisted },
      ip: getClientIp(req),
    });
    return jsonOk({
      application: {
        id: updated.id,
        shortlisted: updated.shortlisted,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
