import { NextRequest } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { errorResponse, jsonOk, requireApiRole, verifySameOrigin } from '@/lib/api';
import { requireApiCompany } from '@/lib/employer';
import { normalizeProfile } from '@/lib/schemas';
import { canonicalSkill } from '@/lib/jobs/taxonomy';
import { enforceRateLimit } from '@/lib/rate-limit';
import { truncate } from '@/lib/utils';

/**
 * Candidate search only returns users who explicitly opted in to being
 * discoverable by employers. Contact details and resume files are never
 * exposed here; employers contact candidates through JOBVANTA messaging.
 */
export async function GET(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['EMPLOYER']);
    await requireApiCompany(user);
    await enforceRateLimit('candidate-search', user.id, 120, 3600);
    const sp = new URL(req.url).searchParams;
    const q = (sp.get('q') || '').trim().toLowerCase().slice(0, 100);
    const skill = (sp.get('skill') || '').trim().toLowerCase().slice(0, 80);
    const location = (sp.get('location') || '').trim().toLowerCase().slice(0, 100);
    const minYears = Math.max(0, Math.min(50, Number(sp.get('minYears') || 0) || 0));
    const tokens = q.split(/\s+/).filter((t) => t.length >= 2).slice(0, 6);

    const db = await getDb();
    const rows = await db.select().from(users).where(and(eq(users.role, 'USER'), eq(users.suspended, false))).limit(1000);
    const results: Array<Record<string, unknown>> = [];
    for (const row of rows) {
      const p = normalizeProfile(row.profile);
      if (!p.searchable || !p.openToWork) continue;
      const allSkills = Array.from(new Set([...p.skills, ...p.technicalSkills, ...p.professionalSkills, ...p.transferableSkills]));
      const haystack = `${row.name} ${row.headline} ${row.location} ${p.location} ${p.summary} ${allSkills.join(' ')} ${p.experience.map((e) => `${e.title} ${e.company}`).join(' ')} ${p.careerPaths.map((c) => c.title).join(' ')}`.toLowerCase();
      if (tokens.length > 0 && !tokens.every((t) => haystack.includes(t))) continue;
      if (skill) {
        const wanted = canonicalSkill(skill).toLowerCase();
        if (!allSkills.some((s) => s.toLowerCase().includes(skill) || canonicalSkill(s).toLowerCase() === wanted)) continue;
      }
      const candidateLocation = (row.location || p.location).toLowerCase();
      if (location && !candidateLocation.includes(location) && !p.preferredLocations.some((l) => l.toLowerCase().includes(location))) continue;
      if (p.yearsExperience < minYears) continue;
      results.push({
        id: row.id,
        name: row.name,
        headline: row.headline || p.careerPaths[0]?.title || '',
        location: row.location || p.location,
        yearsExperience: p.yearsExperience,
        highestEducation: p.highestEducation,
        skills: allSkills.slice(0, 18),
        summary: truncate(p.summary, 260),
        careerPaths: p.careerPaths.map((c) => c.title),
        languages: p.languages,
        openToWork: p.openToWork,
      });
    }
    results.sort((a, b) => Number(b.yearsExperience) - Number(a.yearsExperience));
    return jsonOk({ candidates: results.slice(0, 60), total: results.length, consentNotice: 'Only candidates who opted in to employer discovery are shown. Contact is sent through JOBVANTA.' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export { inArray };
