import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, jobs } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { requireApiCompany } from '@/lib/employer';
import { invalidateSearchCache } from '@/lib/cache';
import { enforceRateLimit } from '@/lib/rate-limit';
import { companyUpdateSchema } from '@/lib/schemas';

export async function GET() {
  try {
    const user = await requireApiRole(['EMPLOYER']);
    const company = await requireApiCompany(user);
    return jsonOk({ company: { ...company, logoUrl: company.logoKey ? `/api/companies/${company.slug}/logo?t=${company.updatedAt.getTime()}` : null } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('employer-profile', user.id, 60, 3600);
    const company = await requireApiCompany(user);
    const data = await parseJson(req, companyUpdateSchema);
    const db = await getDb();
    const now = new Date();
    const updated = await db
      .update(companies)
      .set({
        name: data.name,
        website: data.website,
        industry: data.industry,
        size: data.size,
        description: data.description,
        location: data.location,
        updatedAt: now,
      })
      .where(eq(companies.id, company.id))
      .returning();
    if (data.name !== company.name) {
      await db.update(jobs).set({ companyName: data.name, updatedAt: now }).where(eq(jobs.employerId, company.id));
      invalidateSearchCache();
    }
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'employer.profile_update', targetType: 'company', targetId: company.id, ip: getClientIp(req) });
    return jsonOk({ company: { ...updated[0], logoUrl: updated[0]!.logoKey ? `/api/companies/${company.slug}/logo?t=${now.getTime()}` : null } });
  } catch (error) {
    return errorResponse(error);
  }
}
