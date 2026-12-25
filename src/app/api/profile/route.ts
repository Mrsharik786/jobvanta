import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, parseJson, requireApiUser, verifySameOrigin } from '@/lib/api';
import { toPublicUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { enforceRateLimit } from '@/lib/rate-limit';
import { normalizeProfile, normalizeSettings, profileUpdateSchema } from '@/lib/schemas';

export async function GET() {
  try {
    const user = await requireApiUser();
    return jsonOk({ user }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    await enforceRateLimit('profile-update', user.id, 120, 3600);
    const data = await parseJson(req, profileUpdateSchema);
    const db = await getDb();

    let profile = normalizeProfile(user.profile);
    const settings = normalizeSettings(user.settings);
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };

    if (data.name !== undefined) updates.name = data.name;
    if (data.headline !== undefined) updates.headline = data.headline;
    if (data.phone !== undefined) updates.phone = data.phone;
    if (data.location !== undefined) {
      updates.location = data.location;
      profile.location = data.location;
    }
    if (data.profile) {
      profile = normalizeProfile({ ...profile, ...data.profile });
      if (data.location === undefined) updates.location = profile.location;
    }
    if (data.settings?.notifications) {
      updates.settings = {
        ...settings,
        notifications: { ...settings.notifications, ...data.settings.notifications },
      };
    }
    if (data.onboarded !== undefined) updates.onboarded = data.onboarded;
    updates.profile = profile;

    if (updates.onboarded === undefined) delete updates.onboarded;

    const updated = await db.update(users).set(updates).where(eq(users.id, user.id)).returning();
    if (!updated[0]) throw new Error('User not found');

    const visibilityChanged =
      (data.profile?.searchable !== undefined && data.profile.searchable !== user.profile.searchable) ||
      (data.profile?.resumeVisibleToEmployers !== undefined && data.profile.resumeVisibleToEmployers !== user.profile.resumeVisibleToEmployers);
    if (visibilityChanged) {
      await logAudit({
        actorId: user.id,
        actorEmail: user.email,
        action: 'profile.visibility_changed',
        targetType: 'user',
        targetId: user.id,
        details: { searchable: profile.searchable, resumeVisibleToEmployers: profile.resumeVisibleToEmployers },
        ip: getClientIp(req),
      });
    }
    return jsonOk({ user: toPublicUser(updated[0]) });
  } catch (error) {
    return errorResponse(error);
  }
}
