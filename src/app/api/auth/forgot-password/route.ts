import { NextRequest } from 'next/server';
import { errorResponse, getClientIp, jsonOk, parseJson, verifySameOrigin } from '@/lib/api';
import { getUserRowByEmail } from '@/lib/auth';
import { sendPasswordResetEmail } from '@/lib/auth-tokens';
import { logAudit } from '@/lib/audit';
import { enforceRateLimit } from '@/lib/rate-limit';
import { forgotPasswordSchema } from '@/lib/schemas';

const GENERIC_MESSAGE = 'If an account exists for that email, we sent instructions to reset your password.';

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const ip = getClientIp(req);
    await enforceRateLimit('forgot-password-ip', ip, 10, 3600);
    const data = await parseJson(req, forgotPasswordSchema);
    await enforceRateLimit('forgot-password-email', data.email, 5, 3600);

    const row = await getUserRowByEmail(data.email);
    let devLink: string | undefined;
    if (row && !row.suspended) {
      const result = await sendPasswordResetEmail({ id: row.id, email: row.email, name: row.name });
      devLink = result.devLink;
      await logAudit({ actorId: row.id, actorEmail: row.email, action: 'auth.password_reset_requested', targetType: 'user', targetId: row.id, ip });
    }
    // Always return the same response so this endpoint does not reveal which emails have accounts.
    return jsonOk({ ok: true, message: GENERIC_MESSAGE, ...(devLink ? { devLink } : {}) });
  } catch (error) {
    return errorResponse(error);
  }
}
