import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, parseJson, verifySameOrigin } from '@/lib/api';
import { consumeAuthToken } from '@/lib/auth-tokens';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { emailTokenSchema } from '@/lib/schemas';

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const ip = getClientIp(req);
    await enforceRateLimit('verify-email-ip', ip, 30, 900);
    const data = await parseJson(req, emailTokenSchema);

    const userId = await consumeAuthToken(data.token, 'EMAIL_VERIFY');
    if (!userId) {
      throw new ApiError(400, 'This verification link is invalid or has expired. Sign in and request a new one.', 'INVALID_TOKEN');
    }

    const db = await getDb();
    const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(400, 'This verification link is invalid or has expired. Sign in and request a new one.', 'INVALID_TOKEN');

    const now = new Date();
    await db.update(users).set({ emailVerifiedAt: row.emailVerifiedAt ?? now, updatedAt: now }).where(eq(users.id, userId));
    await logAudit({ actorId: row.id, actorEmail: row.email, action: 'auth.email_verified', targetType: 'user', targetId: row.id, ip });
    return jsonOk({ ok: true, verified: true });
  } catch (error) {
    return errorResponse(error);
  }
}
