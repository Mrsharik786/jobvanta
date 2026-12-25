import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, jobs, resumes, users } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, requireApiUser, verifySameOrigin } from '@/lib/api';
import { destroyCurrentSession } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { deletePrivateFile } from '@/lib/storage';

export async function DELETE(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    const body = (await req.json().catch(() => ({}))) as { confirm?: string };
    if (body.confirm !== 'DELETE') {
      throw new ApiError(400, 'Type DELETE to confirm account deletion.');
    }
    const ip = getClientIp(req);
    const db = await getDb();
    const userResumes = await db.select({ storageKey: resumes.storageKey }).from(resumes).where(eq(resumes.userId, user.id));
    const company = await db.select().from(companies).where(eq(companies.userId, user.id)).limit(1);

    // Remove private files first; database rows cascade afterwards.
    for (const r of userResumes) await deletePrivateFile(r.storageKey);
    if (company[0]) {
      await deletePrivateFile(company[0].logoKey);
      // Employer-posted jobs are removed with the company account.
      await db.delete(jobs).where(eq(jobs.employerId, company[0].id));
    }
    await db.delete(users).where(eq(users.id, user.id));
    await destroyCurrentSession();
    await logAudit({ actorId: null, actorEmail: user.email, action: 'account.deleted', targetType: 'user', targetId: user.id, details: { role: user.role, resumes: userResumes.length }, ip });
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
