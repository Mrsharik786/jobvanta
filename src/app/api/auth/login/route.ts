import { NextRequest } from 'next/server';
import { errorResponse, getClientIp, jsonOk, parseJson, verifySameOrigin } from '@/lib/api';
import { createSession, getDummyHash, getUserRowByEmail, toPublicUser, verifyPassword } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { loginSchema } from '@/lib/schemas';

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const ip = getClientIp(req);
    const data = await parseJson(req, loginSchema);
    await enforceRateLimit('login-ip', ip, 30, 900);
    await enforceRateLimit('login-email', data.email, 10, 900);
    const row = await getUserRowByEmail(data.email);
    if (!row) {
      // Perform a hash comparison anyway so a missing account does not return faster.
      verifyPassword(data.password, getDummyHash());
      throw new ApiError(401, 'Incorrect email or password.', 'INVALID_CREDENTIALS');
    }
    if (!verifyPassword(data.password, row.passwordHash)) {
      await logAudit({ actorId: row.id, actorEmail: row.email, action: 'auth.login_failed', targetType: 'user', targetId: row.id, ip });
      throw new ApiError(401, 'Incorrect email or password.', 'INVALID_CREDENTIALS');
    }
    if (row.suspended) throw new ApiError(403, 'This account is suspended. Contact support for help.', 'ACCOUNT_SUSPENDED');
    await createSession(row.id, req.headers.get('user-agent'));
    await logAudit({ actorId: row.id, actorEmail: row.email, action: 'auth.login', targetType: 'user', targetId: row.id, ip });
    return jsonOk({ user: toPublicUser(row) });
  } catch (error) {
    return errorResponse(error);
  }
}
