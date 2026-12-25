import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies } from '@/db/schema';
import { ensureUuid, errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { createNotification } from '@/lib/notifications';
import { adminEmployerUpdateSchema } from '@/lib/schemas';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    verifySameOrigin(req);
    const actor = await requireApiRole(['ADMIN']);
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'company id');
    const data = await parseJson(req, adminEmployerUpdateSchema);
    const db = await getDb();
    const rows = await db.select().from(companies).where(eq(companies.id, id)).limit(1);
    const company = rows[0];
    if (!company) throw new ApiError(404, 'Company not found.');
    const updates: Partial<typeof companies.$inferInsert> = { updatedAt: new Date() };
    if (data.verificationStatus) {
      updates.verificationStatus = data.verificationStatus;
      updates.verifiedAt = data.verificationStatus === 'VERIFIED' ? new Date() : null;
    }
    if (data.verificationNote !== undefined) updates.verificationNote = data.verificationNote;
    const updated = await db.update(companies).set(updates).where(eq(companies.id, id)).returning();
    if (data.verificationStatus && data.verificationStatus !== company.verificationStatus) {
      const label = data.verificationStatus === 'VERIFIED' ? 'verified' : data.verificationStatus.toLowerCase();
      await createNotification({
        userId: company.userId,
        type: 'SYSTEM',
        title: `Employer verification: ${data.verificationStatus}`,
        body: data.verificationNote ? `Your company profile is now ${label}. Note from the JOBVANTA team: ${data.verificationNote}` : `Your company profile is now ${label}.`,
        link: '/employer/company',
        dedupeKey: `employer-verification:${company.id}:${data.verificationStatus}:${Date.now()}`,
      });
    }
    await logAudit({ actorId: actor.id, actorEmail: actor.email, action: 'admin.employer_update', targetType: 'company', targetId: id, details: { verificationStatus: data.verificationStatus, noteChanged: data.verificationNote !== undefined }, ip: getClientIp(req) });
    return jsonOk({ company: updated[0] });
  } catch (error) {
    return errorResponse(error);
  }
}
