import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, requireApiUser, verifySameOrigin } from '@/lib/api';
import { sendVerificationEmail } from '@/lib/auth-tokens';
import { logAudit } from '@/lib/audit';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    const ip = getClientIp(req);
    await enforceRateLimit('resend-verification', user.id, 5, 3600);

    const db = await getDb();
    const rows = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
    const row = rows[0];
    if (!row) return jsonOk({ ok: true, sent: false });
    if (row.emailVerifiedAt) return jsonOk({ ok: true, sent: false, alreadyVerified: true });

    const result = await sendVerificationEmail({ id: row.id, email: row.email, name: row.name });
    await logAudit({ actorId: row.id, actorEmail: row.email, action: 'auth.verification_resent', targetType: 'user', targetId: row.id, details: { sent: result.sent }, ip });
    return jsonOk({ ok: true, sent: result.sent, ...(result.devLink ? { devLink: result.devLink } : {}) });
  } catch (error) {
    return errorResponse(error);
  }
}
