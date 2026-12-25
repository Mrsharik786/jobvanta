import { NextRequest } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { resumes, users } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, requireApiUser, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { buildProfileFromResume } from '@/lib/schemas';
import { deletePrivateFile, savePrivateFile } from '@/lib/storage';
import { extractResumeText, MAX_RESUME_BYTES, MAX_RESUME_TEXT, type ResumeKind } from '@/lib/resume/extract';
import { parseAndEnhanceResume } from '@/lib/resume/service';
import { resumeToJson } from '@/lib/resume/serialize';
import type { ParsedResume } from '@/lib/types';
import { truncate } from '@/lib/utils';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MIME_BY_KIND: Record<ResumeKind, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
};

export async function GET() {
  try {
    const user = await requireApiUser();
    const db = await getDb();
    const rows = await db.select().from(resumes).where(eq(resumes.userId, user.id)).orderBy(desc(resumes.createdAt));
    return jsonOk({ resumes: rows.map(resumeToJson) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  let savedKey: string | null = null;
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    await enforceRateLimit('resume-upload', user.id, 20, 3600);

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new ApiError(400, 'Upload the resume as multipart form data.');
    }
    const file = form.get('resume');
    if (!file || typeof file === 'string' || typeof (file as File).arrayBuffer !== 'function') {
      throw new ApiError(400, 'Choose a PDF, DOCX, or TXT resume file to upload.');
    }
    const upload = file as File;
    if (upload.size > MAX_RESUME_BYTES) throw new ApiError(400, 'Resume files must be 8 MB or smaller.', 'FILE_TOO_LARGE');
    const rawName = (upload.name || 'resume.txt').replace(/\\/g, '/').split('/').pop() || 'resume.txt';
    const filename = rawName.replace(/[^\w.\- ()]/g, '_').slice(0, 120);
    const buffer = Buffer.from(await upload.arrayBuffer());
    const { text, kind } = await extractResumeText(buffer, filename, upload.type || '');
    const parsed: ParsedResume = await parseAndEnhanceResume(text, user.id);

    const db = await getDb();
    const existing = await db.select({ id: resumes.id, isPrimary: resumes.isPrimary }).from(resumes).where(eq(resumes.userId, user.id));
    const requestedPrimary = String(form.get('makePrimary') ?? '') === 'true' || String(form.get('makePrimary') ?? '') === 'on';
    const makePrimary = existing.length === 0 || requestedPrimary;
    const customName = String(form.get('name') || '').trim();

    const stored = await savePrivateFile('resumes', user.id, kind, buffer);
    savedKey = stored.storageKey;

    if (makePrimary) {
      await db.update(resumes).set({ isPrimary: false, updatedAt: new Date() }).where(eq(resumes.userId, user.id));
    }
    const inserted = await db
      .insert(resumes)
      .values({
        userId: user.id,
        name: truncate(customName || filename.replace(/\.[^.]+$/, ''), 80) || 'My resume',
        filename,
        mimeType: MIME_BY_KIND[kind] ?? upload.type ?? 'application/octet-stream',
        sizeBytes: buffer.length,
        storageKey: stored.storageKey,
        isPrimary: makePrimary,
        parseStatus: 'PARSED',
        rawText: text.slice(0, MAX_RESUME_TEXT),
        parsedData: parsed,
        atsScore: parsed.atsScore ?? 0,
        source: 'UPLOAD',
      })
      .returning();
    const row = inserted[0]!;

    if (makePrimary) {
      const prev = user.profile;
      const newProfile = buildProfileFromResume(parsed, prev);
      const location = user.location || parsed.location || '';
      newProfile.location = location;
      if (!newProfile.desiredTitle) newProfile.desiredTitle = parsed.experience[0]?.title || parsed.careerPaths[0]?.title || '';
      await db
        .update(users)
        .set({
          profile: newProfile,
          name: user.name || parsed.name || user.name,
          location,
          phone: user.phone || parsed.phone || '',
          headline: user.headline || parsed.experience[0]?.title || parsed.careerPaths[0]?.title || '',
          onboarded: true,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id));
    }

    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'resume.upload', targetType: 'resume', targetId: row.id, details: { kind, sizeBytes: buffer.length, makePrimary, parser: parsed.parseMethod }, ip: getClientIp(req) });
    return jsonOk({ resume: resumeToJson(row), profileUpdated: makePrimary }, { status: 201 });
  } catch (error) {
    if (savedKey) await deletePrivateFile(savedKey);
    return errorResponse(error);
  }
}
