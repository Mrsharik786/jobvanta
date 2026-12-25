import { NextRequest } from 'next/server';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { notifications } from '@/db/schema';
import { ensureUuid, errorResponse, jsonOk, requireApiUser, verifySameOrigin } from '@/lib/api';
import { markNotificationsRead } from '@/lib/notifications';

export async function GET() {
  try {
    const user = await requireApiUser();
    const db = await getDb();
    const rows = await db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(40);
    const unread = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
    return jsonOk(
      {
        notifications: rows.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          body: n.body,
          link: n.link,
          read: Boolean(n.readAt),
          createdAt: n.createdAt.toISOString(),
        })),
        unread: unread[0]?.count ?? 0,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    const body = (await req.json().catch(() => ({}))) as { id?: string; all?: boolean };
    if (body.id) ensureUuid(body.id, 'notification id');
    await markNotificationsRead(user.id, body.id);
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
