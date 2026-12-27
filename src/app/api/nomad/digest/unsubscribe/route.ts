import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { verifyDigestUnsubscribeToken } from '@/lib/nomad-digest';
import { normalizeSettings } from '@/lib/schemas';

function page(title: string, message: string, status: number): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>${title} · JOBVANTA</title></head><body style="font-family:Inter,Arial,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:40px 16px"><main style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px"><p style="font-weight:800;font-size:20px;margin:0 0 12px">JOBVANTA</p><h1 style="font-size:22px;margin:0 0 10px">${title}</h1><p style="line-height:1.6;color:#475569;margin:0 0 18px">${message}</p><p style="font-size:13px;margin:0"><a href="/nomad/weekly" style="color:#059669;font-weight:600">New remote jobs this week</a> · <a href="/settings" style="color:#059669;font-weight:600">Notification settings</a></p></main></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

const INVALID_LINK = {
  status: 400,
  title: 'Invalid link',
  message: 'This unsubscribe link is not valid. Sign in and turn off the weekly remote digest in Settings.',
};

async function turnDigestOff(token: string) {
  const userId = verifyDigestUnsubscribeToken(token);
  if (!userId) return INVALID_LINK;
  try {
    const db = await getDb();
    const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    const row = rows[0];
    if (!row) {
      return { status: 200, title: 'Digest is off', message: 'This account no longer exists, so no emails will be sent.' };
    }
    const settings = normalizeSettings(row.settings);
    if (settings.notifications.remoteDigest !== false) {
      settings.notifications.remoteDigest = false;
      await db.update(users).set({ settings, updatedAt: new Date() }).where(eq(users.id, userId));
    }
    return { status: 200, title: 'Weekly remote digest is off', message: 'You will not get the weekly remote job digest any more. Other alerts follow your notification settings.' };
  } catch (error) {
    console.error('Digest unsubscribe failed', error);
    return { status: 500, title: 'Could not update', message: 'Please try again, or turn off the weekly remote digest in Settings.' };
  }
}

/** One-click unsubscribe link from the weekly remote digest email. */
export async function GET(req: NextRequest) {
  const result = await turnDigestOff(req.nextUrl.searchParams.get('token') || '');
  return page(result.title, result.message, result.status);
}

/**
 * One-click unsubscribe POST from mail apps (List-Unsubscribe-Post, RFC 8058).
 * The signed token comes from the link URL or a form body.
 */
export async function POST(req: NextRequest) {
  let token = req.nextUrl.searchParams.get('token') || '';
  if (!token) {
    try {
      if ((req.headers.get('content-type') || '').includes('application/x-www-form-urlencoded')) {
        const form = await req.formData();
        const bodyToken = form.get('token');
        if (typeof bodyToken === 'string') token = bodyToken;
      }
    } catch {
      // Ignore a malformed body. The token check below rejects a missing token.
    }
  }
  const result = await turnDigestOff(token);
  return page(result.title, result.message, result.status);
}
