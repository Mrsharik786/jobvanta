import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { pushSubscriptions } from '@/db/schema';
import { errorResponse, jsonOk, parseJson, requireApiUser, verifySameOrigin } from '@/lib/api';
import { getVapidPublicKey, isPushConfigured } from '@/lib/push';
import { pushSubscribeSchema } from '@/lib/schemas';

export async function GET() {
  try {
    const user = await requireApiUser();
    const db = await getDb();
    const count = await db.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, user.id));
    return jsonOk({ configured: isPushConfigured(), publicKey: getVapidPublicKey(), subscriptions: count.length });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    const data = await parseJson(req, pushSubscribeSchema);
    const db = await getDb();
    await db
      .insert(pushSubscriptions)
      .values({ userId: user.id, endpoint: data.endpoint, p256dh: data.keys.p256dh, auth: data.keys.auth })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { userId: user.id, p256dh: data.keys.p256dh, auth: data.keys.auth },
      });
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    const body = (await req.json().catch(() => ({}))) as { endpoint?: string };
    const db = await getDb();
    if (body.endpoint) {
      await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, user.id), eq(pushSubscriptions.endpoint, body.endpoint)));
    } else {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, user.id));
    }
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
