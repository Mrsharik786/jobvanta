import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { requireApiCompany } from '@/lib/employer';
import { enforceRateLimit } from '@/lib/rate-limit';
import { verificationRequestSchema } from '@/lib/schemas';

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('employer-verify', user.id, 10, 3600);
    const company = await requireApiCompany(user);
    const data = await parseJson(req, verificationRequestSchema);
    if (company.verificationStatus === 'VERIFIED') return jsonOk({ company });
    const db = await getDb();
    const updated = await db
      .update(companies)
      .set({ verificationStatus: 'PENDING', verificationNote: data.note, updatedAt: new Date() })
      .where(eq(companies.id, company.id))
      .returning();
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'employer.verification_requested', targetType: 'company', targetId: company.id, details: { note: data.note.slice(0, 300) }, ip: getClientIp(req) });
    return jsonOk({ company: updated[0] });
  } catch (error) {
    return errorResponse(error);
  }
}
