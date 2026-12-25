import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, jobs } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { requireApiCompany } from '@/lib/employer';
import { cacheDeletePrefix } from '@/lib/cache';
import { deletePrivateFile, savePrivateFile } from '@/lib/storage';

export const runtime = 'nodejs';
const MAX_LOGO = 2 * 1024 * 1024;

function detectImage(buffer: Buffer): { ext: string; mime: string } | null {
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return { ext: 'png', mime: 'image/png' };
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  return null;
}

export async function POST(req: NextRequest) {
  let newKey: string | null = null;
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    const company = await requireApiCompany(user);
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new ApiError(400, 'Upload the logo as multipart form data.');
    }
    const file = form.get('logo');
    if (!file || typeof file === 'string' || typeof (file as File).arrayBuffer !== 'function') throw new ApiError(400, 'Choose a PNG, JPG, or WebP logo.');
    const upload = file as File;
    if (upload.size > MAX_LOGO) throw new ApiError(400, 'Company logos must be 2 MB or smaller.');
    const buffer = Buffer.from(await upload.arrayBuffer());
    const kind = detectImage(buffer);
    if (!kind) throw new ApiError(400, 'The logo must be a real PNG, JPG, or WebP image.');
    const stored = await savePrivateFile('logos', company.id, kind.ext, buffer);
    newKey = stored.storageKey;
    const db = await getDb();
    const now = new Date();
    const oldKey = company.logoKey;
    const logoUrl = `/api/companies/${company.slug}/logo?t=${now.getTime()}`;
    await db.update(companies).set({ logoKey: stored.storageKey, logoMime: kind.mime, updatedAt: now }).where(eq(companies.id, company.id));
    await db.update(jobs).set({ companyLogo: logoUrl, updatedAt: now }).where(eq(jobs.employerId, company.id));
    if (oldKey) await deletePrivateFile(oldKey);
    cacheDeletePrefix('facets:');
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'employer.logo_upload', targetType: 'company', targetId: company.id, details: { mime: kind.mime, bytes: buffer.length }, ip: getClientIp(req) });
    return jsonOk({ ok: true, logoUrl });
  } catch (error) {
    if (newKey) await deletePrivateFile(newKey);
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    const company = await requireApiCompany(user);
    const db = await getDb();
    const now = new Date();
    if (company.logoKey) await deletePrivateFile(company.logoKey);
    await db.update(companies).set({ logoKey: null, logoMime: null, updatedAt: now }).where(eq(companies.id, company.id));
    await db.update(jobs).set({ companyLogo: null, updatedAt: now }).where(eq(jobs.employerId, company.id));
    cacheDeletePrefix('facets:');
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'employer.logo_remove', targetType: 'company', targetId: company.id, ip: getClientIp(req) });
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
