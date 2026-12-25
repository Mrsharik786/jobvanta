import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companyMembers, users } from '@/db/schema';
import { ensureUuid, errorResponse, getClientIp, jsonOk, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { requireApiCompanyOwner } from '@/lib/employer';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('employer-team-remove', user.id, 60, 3600);
    const company = await requireApiCompanyOwner(user);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'team member id');
    const db = await getDb();

    const rows = await db
      .select({
        member: companyMembers,
        memberEmail: users.email,
      })
      .from(companyMembers)
      .innerJoin(users, eq(users.id, companyMembers.userId))
      .where(and(eq(companyMembers.id, id), eq(companyMembers.companyId, company.id)))
      .limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(404, 'Team member not found.');
    if (row.member.userId === company.userId || row.member.role === 'OWNER') {
      throw new ApiError(400, 'The company owner cannot be removed from the team.', 'OWNER_REMOVE');
    }

    await db.delete(companyMembers).where(eq(companyMembers.id, id));
    await logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'employer.team_remove',
      targetType: 'user',
      targetId: row.member.userId,
      details: { companyId: company.id, email: row.memberEmail },
      ip: getClientIp(req),
    });
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
