import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { jobs } from '@/db/schema';
import type { PublicUser, UserProfile } from '@/lib/types';
import { canonicalSkill, extractSkills } from '@/lib/jobs/taxonomy';
import { getLearningResources, type LearningResource } from '@/lib/learning-resources';

export interface SkillGap {
  skill: string;
  requiredCount: number;
  preferredCount: number;
  totalCount: number;
  /** Share of analyzed listings that list this skill as required (0-100, rounded). */
  demandPct: number;
  resources: LearningResource[];
}

export interface SkillPlan {
  targetRole: string;
  source: 'title' | 'all-jobs';
  analyzedJobs: number;
  gaps: SkillGap[];
  matched: Array<{ skill: string; count: number }>;
  note: string;
}

const TITLE_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'our', 'are', 'will', 'have', 'into', 'per', 'job', 'role',
  'work', 'working', 'team', 'level', 'entry', 'senior', 'junior', 'lead', 'staff', 'principal', 'manager', 'associate',
  'assistant', 'representative', 'specialist', 'coordinator', 'agent', 'officer', 'full', 'time', 'part', 'remote', 'hybrid',
  'onsite', 'new', 'years', 'year', 'experience', 'required', 'preferred', 'plus', 'us', 'usa',
]);

function significantTitleWords(title: string): string[] {
  return Array.from(
    new Set(
      title
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !TITLE_STOPWORDS.has(w)),
    ),
  ).slice(0, 4);
}

/** Canonical lowercase skills from the profile lists and experience text. */
export function userSkillSet(profile: UserProfile): Set<string> {
  const raw = [
    ...(profile.skills ?? []),
    ...(profile.technicalSkills ?? []),
    ...(profile.professionalSkills ?? []),
    ...(profile.transferableSkills ?? []),
    ...(profile.certifications ?? []),
    ...(profile.experience ?? []).flatMap((e) => extractSkills(`${e.title ?? ''} ${e.description ?? ''}`)),
  ];
  const out = new Set<string>();
  for (const value of raw) {
    const canonical = canonicalSkill(value).toLowerCase();
    if (canonical) out.add(canonical);
  }
  return out;
}

/**
 * Count skills listed in active jobs related to the user's target role, then
 * compare them with the skills shown in the user's profile. Everything comes
 * from stored listings and profile data; nothing is guessed.
 */
export async function buildSkillPlan(user: PublicUser): Promise<SkillPlan> {
  const db = await getDb();
  const profile = user.profile;
  const targetRole = (profile.desiredTitle || profile.careerPaths?.[0]?.title || profile.experience?.[0]?.title || '').trim();
  const columns = { title: jobs.title, skillsRequired: jobs.skillsRequired, skillsPreferred: jobs.skillsPreferred };
  const active = and(eq(jobs.status, 'ACTIVE'), eq(jobs.isActive, true));

  let rows: Array<{ title: string; skillsRequired: string[] | null; skillsPreferred: string[] | null }> = [];
  let source: SkillPlan['source'] = 'all-jobs';
  let titleMatched = false;

  if (targetRole) {
    const words = significantTitleWords(targetRole);
    if (words.length > 0) {
      const conditions = words.map((w) => ilike(jobs.title, `%${w}%`));
      const matched = await db
        .select(columns)
        .from(jobs)
        .where(and(active, conditions.length === 1 ? conditions[0] : or(...conditions)))
        .orderBy(desc(sql`coalesce(${jobs.postedAt}, ${jobs.discoveredAt})`))
        .limit(200);
      if (matched.length > 0) {
        rows = matched;
        source = 'title';
        titleMatched = true;
      }
    }
  }

  if (rows.length === 0) {
    rows = await db
      .select(columns)
      .from(jobs)
      .where(active)
      .orderBy(desc(sql`coalesce(${jobs.postedAt}, ${jobs.discoveredAt})`))
      .limit(200);
    source = 'all-jobs';
  }

  const analyzedJobs = rows.length;
  if (analyzedJobs === 0) {
    return {
      targetRole,
      source,
      analyzedJobs: 0,
      gaps: [],
      matched: [],
      note: 'No active jobs are available to analyze yet. Run discovery or check back later.',
    };
  }

  const requiredCounts = new Map<string, { skill: string; count: number }>();
  const preferredCounts = new Map<string, { skill: string; count: number }>();
  for (const row of rows) {
    const reqSeen = new Set<string>();
    for (const raw of row.skillsRequired ?? []) {
      const skill = canonicalSkill(raw);
      const key = skill.toLowerCase();
      if (!key || reqSeen.has(key)) continue;
      reqSeen.add(key);
      const prev = requiredCounts.get(key);
      requiredCounts.set(key, { skill, count: (prev?.count ?? 0) + 1 });
    }
    const prefSeen = new Set<string>();
    for (const raw of row.skillsPreferred ?? []) {
      const skill = canonicalSkill(raw);
      const key = skill.toLowerCase();
      if (!key || prefSeen.has(key)) continue;
      prefSeen.add(key);
      const prev = preferredCounts.get(key);
      preferredCounts.set(key, { skill, count: (prev?.count ?? 0) + 1 });
    }
  }

  const userSkills = userSkillSet(profile);
  const allKeys = new Set<string>([...requiredCounts.keys(), ...preferredCounts.keys()]);

  const gaps: SkillGap[] = [];
  for (const key of allKeys) {
    if (userSkills.has(key)) continue;
    const req = requiredCounts.get(key)?.count ?? 0;
    const pref = preferredCounts.get(key)?.count ?? 0;
    const skill = requiredCounts.get(key)?.skill ?? preferredCounts.get(key)?.skill ?? key;
    gaps.push({
      skill,
      requiredCount: req,
      preferredCount: pref,
      totalCount: req + pref,
      demandPct: Math.round((req / analyzedJobs) * 100),
      resources: getLearningResources(skill).slice(0, 2),
    });
  }
  gaps.sort((a, b) => b.requiredCount - a.requiredCount || b.totalCount - a.totalCount || a.skill.localeCompare(b.skill));

  const matched: Array<{ skill: string; count: number }> = [];
  for (const key of userSkills) {
    const req = requiredCounts.get(key)?.count ?? 0;
    const pref = preferredCounts.get(key)?.count ?? 0;
    const total = req + pref;
    if (total <= 0) continue;
    const skill = requiredCounts.get(key)?.skill ?? preferredCounts.get(key)?.skill ?? canonicalSkill(key);
    matched.push({ skill, count: total });
  }
  matched.sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill));

  let note: string;
  if (titleMatched) {
    note = `Skills were counted from ${analyzedJobs} active listing${analyzedJobs === 1 ? '' : 's'} whose title matches “${targetRole}”.`;
  } else if (targetRole) {
    note = `No active listings matched the title “${targetRole}” right now, so skills were counted from ${analyzedJobs} recent active listings.`;
  } else {
    note = `No target role is set yet, so skills were counted from ${analyzedJobs} recent active listings. Add a desired title in Settings to focus this plan.`;
  }

  return {
    targetRole,
    source,
    analyzedJobs,
    gaps: gaps.slice(0, 8),
    matched: matched.slice(0, 12),
    note,
  };
}
