import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { resumes, users } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, parseJson, requireApiUser, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { enforceRateLimit } from '@/lib/rate-limit';
import { buildProfileFromResume, normalizeProfile, resumeBuildSchema } from '@/lib/schemas';
import { formatResumeText } from '@/lib/resume/format';
import { parseResumeText } from '@/lib/resume/parser';
import { resumeToJson } from '@/lib/resume/serialize';
import { logAIUsage } from '@/lib/ai/provider';
import { slugify } from '@/lib/utils';
import type { ParsedResume } from '@/lib/types';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    await enforceRateLimit('resume-build', user.id, 30, 3600);
    const data = await parseJson(req, resumeBuildSchema);
    const started = Date.now();

    const text = formatResumeText({
      name: data.name,
      email: data.email,
      phone: data.phone,
      location: data.location || user.location,
      summary: data.summary,
      skills: data.skills,
      experience: data.experience,
      education: data.education,
      certifications: data.certifications,
      languages: data.languages,
    });
    const parsed: ParsedResume = parseResumeText(text, 'builder');
    parsed.name = data.name;
    parsed.email = data.email || parsed.email;
    parsed.phone = data.phone || parsed.phone;
    parsed.location = data.location || user.location || parsed.location;
    if (data.summary.trim()) parsed.summary = data.summary.trim();
    if (data.desiredTitle.trim()) {
      parsed.careerPaths = parsed.careerPaths.map((p, i) => (i === 0 ? { ...p, title: data.desiredTitle.trim() } : p));
    }

    const db = await getDb();
    if (data.makePrimary) {
      await db.update(resumes).set({ isPrimary: false, updatedAt: new Date() }).where(eq(resumes.userId, user.id));
    }
    const existingCount = await db.select({ id: resumes.id }).from(resumes).where(eq(resumes.userId, user.id));
    const makePrimary = data.makePrimary || existingCount.length === 0;
    const inserted = await db
      .insert(resumes)
      .values({
        userId: user.id,
        name: (data.desiredTitle ? `${data.desiredTitle} resume` : 'Built resume').slice(0, 80),
        filename: `${slugify(data.name) || 'my'}-resume.txt`,
        mimeType: 'text/plain',
        sizeBytes: Buffer.byteLength(text, 'utf8'),
        storageKey: null,
        isPrimary: makePrimary,
        parseStatus: 'PARSED',
        rawText: text,
        parsedData: parsed,
        atsScore: parsed.atsScore,
        source: 'BUILDER',
      })
      .returning();
    const row = inserted[0]!;

    if (makePrimary) {
      const prev = normalizeProfile(user.profile);
      const profile = buildProfileFromResume(parsed, prev);
      profile.location = data.location || prev.location || user.location;
      profile.desiredTitle = data.desiredTitle.trim() || prev.desiredTitle || parsed.careerPaths[0]?.title || '';
      await db
        .update(users)
        .set({
          name: data.name,
          location: data.location || user.location,
          phone: data.phone || user.phone,
          headline: user.headline || profile.desiredTitle || parsed.experience[0]?.title || '',
          profile,
          onboarded: true,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id));
    }

    await logAIUsage({ userId: user.id, operation: 'resume_builder', provider: 'local', model: 'Built-in formatter', durationMs: Date.now() - started });
    await logAudit({ actorId: user.id, actorEmail: user.email, action: 'resume.builder_save', targetType: 'resume', targetId: row.id, details: { makePrimary }, ip: getClientIp(req) });
    return jsonOk({ resume: resumeToJson(row), profileUpdated: makePrimary }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
