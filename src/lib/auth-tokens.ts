import crypto from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { getDb } from '@/db';
import { authTokens } from '@/db/schema';
import { hashToken } from './auth';
import { isEmailConfigured, sendEmail } from './email';

export type AuthTokenType = 'PASSWORD_RESET' | 'EMAIL_VERIFY';

const TTL_MS: Record<AuthTokenType, number> = {
  PASSWORD_RESET: 60 * 60 * 1000,
  EMAIL_VERIFY: 24 * 60 * 60 * 1000,
};

export function authAppUrl(): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

/** Create a random, single-use token. Only its hash is stored. Older unused tokens of the same type are removed. */
export async function issueAuthToken(userId: string, type: AuthTokenType): Promise<string> {
  const db = await getDb();
  const token = crypto.randomBytes(32).toString('base64url');
  await db
    .delete(authTokens)
    .where(and(eq(authTokens.userId, userId), eq(authTokens.type, type), isNull(authTokens.usedAt)));
  await db.insert(authTokens).values({
    userId,
    type,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + TTL_MS[type]),
  });
  return token;
}

/** Atomically mark a valid, unused, unexpired token as used and return its user id. */
export async function consumeAuthToken(token: string, type: AuthTokenType): Promise<string | null> {
  if (!token || token.length < 20 || token.length > 200) return null;
  const db = await getDb();
  const rows = await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(token)),
        eq(authTokens.type, type),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .returning({ userId: authTokens.userId });
  return rows[0]?.userId ?? null;
}

export interface SendTokenEmailResult {
  sent: boolean;
  /** Only set for local development when no email provider is configured. Never set in production. */
  devLink?: string;
}

function devLinkFallback(label: string, email: string, link: string): string | null {
  if (isEmailConfigured() || process.env.NODE_ENV === 'production') return null;
  console.info(`[JOBVANTA dev] ${label} for ${email}: ${link}`);
  return link;
}

export async function sendPasswordResetEmail(user: { id: string; email: string; name: string }): Promise<SendTokenEmailResult> {
  if (!isEmailConfigured() && process.env.NODE_ENV === 'production') return { sent: false };
  const token = await issueAuthToken(user.id, 'PASSWORD_RESET');
  const link = `${authAppUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  const devLink = devLinkFallback('Password reset link', user.email, link);
  if (devLink) return { sent: false, devLink };

  const sent = await sendEmail({
    to: user.email,
    subject: 'Reset your JOBVANTA password',
    text: [
      `Hi ${user.name || 'there'},`,
      '',
      'We received a request to reset your JOBVANTA password. Open this link to choose a new password:',
      link,
      '',
      'This link works once and expires in 1 hour.',
      'If you did not ask for a password reset, you can ignore this email. Your password will not change.',
    ].join('\n'),
  });
  return { sent };
}

export async function sendVerificationEmail(user: { id: string; email: string; name: string }): Promise<SendTokenEmailResult> {
  if (!isEmailConfigured() && process.env.NODE_ENV === 'production') return { sent: false };
  const token = await issueAuthToken(user.id, 'EMAIL_VERIFY');
  const link = `${authAppUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  const devLink = devLinkFallback('Email verification link', user.email, link);
  if (devLink) return { sent: false, devLink };

  const sent = await sendEmail({
    to: user.email,
    subject: 'Verify your email for JOBVANTA',
    text: [
      `Hi ${user.name || 'there'},`,
      '',
      'Confirm your email address so we can send you job alerts, application reminders, and employer messages:',
      link,
      '',
      'This link expires in 24 hours.',
      'If you did not create a JOBVANTA account, you can ignore this email.',
    ].join('\n'),
  });
  return { sent };
}
