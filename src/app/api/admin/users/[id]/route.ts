import { NextRequest } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, jobs, resumes, sessions, users } from '@/db/schema';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { deletePrivateFile } from '@/lib/storage';
import { adminUserUpdateSchema } from '@/lib/schemas';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const actor = await requireApiRole(['ADMIN']);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'user id');
    const data = await parseJson(req, adminUserUpdateSchema);
    if (id === actor.id && ((data.role && data.role !== 'ADMIN') || data.suspended === true)) {
      throw new ApiError(400, 'You cannot remove your own admin access or suspend your own account.');
    }
    const db = await getDb();
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    const target = rows[0];
    if (!target) throw new ApiError(404, 'User not found.');
    if (target.role === 'ADMIN' && data.role && data.role !== 'ADMIN') {
      const admins = await db.select({ count: sql<number>`count(*)::int` }).from(users).where(eq(users.role, 'ADMIN'));
      if ((admins[0]?.count ?? 0) <= 1) throw new ApiError(400, 'The platform needs at least one admin.');
    }
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (data.role) updates.role = data.role;
    if (data.plan) updates.plan = data.plan;
    if (data.suspended !== undefined) updates.suspended = data.suspended;
    const updated = await db.update(users).set(updates).where(eq(users.id, id)).returning();
    if (data.suspended === true || (data.role && data.role !== target.role)) {
      await db.delete(sessions).where(eq(sessions.userId, id));
    }
    await logAudit({ actorId: actor.id, actorEmail: actor.email, action: 'admin.user_update', targetType: 'user', targetId: id, details: { role: updates.role, plan: updates.plan, suspended: updates.suspended }, ip: getClientIp(req) });
    return jsonOk({ user: { id: updated[0]!.id, name: updated[0]!.name, email: updated[0]!.email, role: updated[0]!.role, plan: updated[0]!.plan, suspended: updated[0]!.suspended } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    verifySameOrigin(req);
    const actor = await requireApiRole(['ADMIN']);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'user id');
    if (id === actor.id) throw new ApiError(400, 'You cannot delete your own account from the admin panel.');
    const db = await getDb();
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    const target = rows[0];
    if (!target) throw new ApiError(404, 'User not found.');
    const userResumes = await db.select({ storageKey: resumes.storageKey }).from(resumes).where(eq(resumes.userId, id));
    const company = await db.select().from(companies).where(eq(companies.userId, id)).limit(1);
    for (const r of userResumes) await deletePrivateFile(r.storageKey);
    if (company[0]) {
      await deletePrivateFile(company[0].logoKey);
      await db.delete(jobs).where(eq(jobs.employerId, company[0].id));
    }
    await db.delete(users).where(eq(users.id, id));
    await logAudit({ actorId: actor.id, actorEmail: actor.email, action: 'admin.user_delete', targetType: 'user', targetId: id, details: { email: target.email, role: target.role }, ip: getClientIp(req) });
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
