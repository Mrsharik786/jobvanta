import { NextRequest } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { platformSettings } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { adminSettingsSchema } from '@/lib/schemas';

export async function GET() {
  try {
    await requireApiRole(['ADMIN']);
    const db = await getDb();
    const rows = await db.select().from(platformSettings).orderBy(desc(platformSettings.updatedAt));
    return jsonOk({ settings: rows }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const actor = await requireApiRole(['ADMIN']);
    const data = await parseJson(req, adminSettingsSchema);
    if (!/^[a-z][a-z0-9_.-]{1,60}$/.test(data.key) || data.key.startsWith('auth.') || data.key.startsWith('security.')) {
      throw new ApiError(400, 'Use a lowercase setting key. Keys beginning with auth. or security. are reserved.');
    }
    const serialized = JSON.stringify(data.value);
    if (serialized.length > 20000) throw new ApiError(400, 'Setting value is too large.');
    const db = await getDb();
    const now = new Date();
    await db
      .insert(platformSettings)
      .values({ key: data.key, value: data.value, updatedAt: now })
      .onConflictDoUpdate({ target: platformSettings.key, set: { value: data.value, updatedAt: now } });
    await logAudit({ actorId: actor.id, actorEmail: actor.email, action: 'admin.setting_update', targetType: 'setting', targetId: data.key, details: { keys: Object.keys(data.value) }, ip: getClientIp(req) });
    return jsonOk({ ok: true, key: data.key, value: data.value, updatedAt: now.toISOString() });
  } catch (error) {
    return errorResponse(error);
  }
}
