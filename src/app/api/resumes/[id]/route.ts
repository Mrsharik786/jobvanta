import { NextRequest } from 'next/server';
import { and, desc, eq, ne } from 'drizzle-orm';
import { getDb } from '@/db';
import { resumes, users } from '@/db/schema';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiUser, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { buildProfileFromResume, normalizeProfile, resumeUpdateSchema } from '@/lib/schemas';
import { deletePrivateFile } from '@/lib/storage';
import { resumeToJson } from '@/lib/resume/serialize';
import type { ParsedResume } from '@/lib/types';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const user = await requireApiUser();
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'resume id');
    const db = await getDb();
    const rows = await db.select().from(resumes).where(and(eq(resumes.id, id), eq(resumes.userId, user.id))).limit(1);
    if (!rows[0]) throw new ApiError(404, 'Resume not found.');
    return jsonOk({ resume: resumeToJson(rows[0]) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'resume id');
    const data = await parseJson(req, resumeUpdateSchema);
    const db = await getDb();
    const rows = await db.select().from(resumes).where(and(eq(resumes.id, id), eq(resumes.userId, user.id))).limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(404, 'Resume not found.');

    const updates: Partial<typeof resumes.$inferInsert> = { updatedAt: new Date() };
    if (data.name !== undefined) updates.name = data.name;
    if (data.isPrimary === true) {
      await db.update(resumes).set({ isPrimary: false, updatedAt: new Date() }).where(and(eq(resumes.userId, user.id), ne(resumes.id, id)));
      updates.isPrimary = true;
    }
    if (data.parsedData) {
      const parsed = data.parsedData as ParsedResume;
      parsed.atsScore = parsed.atsScore ?? row.atsScore;
      updates.parsedData = parsed;
      updates.atsScore = parsed.atsScore;
    }

    const updatedRows = await db.update(resumes).set(updates).where(eq(resumes.id, id)).returning();
    const updated = updatedRows[0]!;

    if (updated.isPrimary && (data.parsedData || data.isPrimary)) {
      const prev = normalizeProfile(user.profile);
      const nextProfile = buildProfileFromResume(updated.parsedData, prev);
      nextProfile.location = prev.location || updated.parsedData.location || user.location;
      await db.update(users).set({ profile: nextProfile, onboarded: true, updatedAt: new Date() }).where(eq(users.id, user.id));
    }
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'resume.update', targetType: 'resume', targetId: id, details: { fields: Object.keys(data) }, ip: getClientIp(req) });
    return jsonOk({ resume: resumeToJson(updated) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'resume id');
    const db = await getDb();
    const rows = await db.select().from(resumes).where(and(eq(resumes.id, id), eq(resumes.userId, user.id))).limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(404, 'Resume not found.');

    await deletePrivateFile(row.storageKey);
    await db.delete(resumes).where(eq(resumes.id, id));

    if (row.isPrimary) {
      const others = await db.select().from(resumes).where(eq(resumes.userId, user.id)).orderBy(desc(resumes.updatedAt)).limit(1);
      if (others[0]) {
        await db.update(resumes).set({ isPrimary: true, updatedAt: new Date() }).where(eq(resumes.id, others[0].id));
        const prev = normalizeProfile(user.profile);
        const nextProfile = buildProfileFromResume(others[0].parsedData, prev);
        nextProfile.location = prev.location || others[0].parsedData.location || user.location;
        await db.update(users).set({ profile: nextProfile, updatedAt: new Date() }).where(eq(users.id, user.id));
      }
    }
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'resume.delete', targetType: 'resume', targetId: id, ip: getClientIp(req) });
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
