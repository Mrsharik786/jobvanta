import { NextRequest } from 'next/server';
import { errorResponse, getClientIp, jsonOk, parseJson, verifySameOrigin } from '@/lib/api';
import { createSession, registerUser } from '@/lib/auth';
import { sendVerificationEmail } from '@/lib/auth-tokens';
import { logAudit } from '@/lib/audit';
import { enforceRateLimit } from '@/lib/rate-limit';
import { registerSchema } from '@/lib/schemas';

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const ip = getClientIp(req);
    await enforceRateLimit('register', ip, 10, 3600);
    const data = await parseJson(req, registerSchema);
    if (data.website) throw new Error('Spam detected');
    if (data.role === 'EMPLOYER' && data.companyName.trim().length < 2) {
      return jsonOk({ error: 'Enter your company name to create an employer account.' }, { status: 400 });
    }
    const user = await registerUser({
      name: data.name,
      email: data.email,
      password: data.password,
      role: data.role,
      companyName: data.companyName,
    });
    await createSession(user.id, req.headers.get('user-agent'));
    try {
      const verification = await sendVerificationEmail({ id: user.id, email: user.email, name: user.name });
      await logAudit({ actorId: user.id, actorEmail: user.email, action: 'auth.verification_sent', targetType: 'user', targetId: user.id, details: { sent: verification.sent }, ip });
    } catch (error) {
      // A mail problem must never block account creation.
      console.error('Verification email failed', error);
    }
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'auth.register', targetType: 'user', targetId: user.id, details: { role: user.role }, ip });
    return jsonOk({ user }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
