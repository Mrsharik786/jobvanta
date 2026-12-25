import { NextRequest } from 'next/server';
import { errorResponse, jsonOk, verifySameOrigin } from '@/lib/api';
import { destroyCurrentSession, getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await getCurrentUser();
    await destroyCurrentSession();
    if (user) await logAudit({ actorId: user.id, actorEmail: user.email, action: 'auth.logout', targetType: 'user', targetId: user.id });
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
