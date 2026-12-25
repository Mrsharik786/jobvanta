import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { sessions, users } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, parseJson, verifySameOrigin } from '@/lib/api';
import { hashPassword } from '@/lib/auth';
import { consumeAuthToken } from '@/lib/auth-tokens';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { resetPasswordSchema } from '@/lib/schemas';

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const ip = getClientIp(req);
    await enforceRateLimit('reset-password-ip', ip, 20, 900);
    const data = await parseJson(req, resetPasswordSchema);

    const userId = await consumeAuthToken(data.token, 'PASSWORD_RESET');
    if (!userId) {
      throw new ApiError(400, 'This reset link is invalid or has expired. Request a new one.', 'INVALID_TOKEN');
    }

    const db = await getDb();
    const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(400, 'This reset link is invalid or has expired. Request a new one.', 'INVALID_TOKEN');
    if (row.suspended) throw new ApiError(403, 'This account is suspended. Contact support for help.', 'ACCOUNT_SUSPENDED');

    const now = new Date();
    await db
      .update(users)
      .set({
        passwordHash: hashPassword(data.password),
        emailVerifiedAt: row.emailVerifiedAt ?? now,
        updatedAt: now,
      })
      .where(eq(users.id, userId));
    // Sign the account out everywhere after a password change.
    await db.delete(sessions).where(eq(sessions.userId, userId));
    await logAudit({ actorId: row.id, actorEmail: row.email, action: 'auth.password_reset', targetType: 'user', targetId: row.id, ip });
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
