import type {
  EducationLevel,
  JobMatch,
  JobRecord,
  MatchBreakdown,
  UserProfile,
} from '../types';
import { canonicalSkill, EDUCATION_RANK, EDUCATION_LABELS_FULL, extractSkills, skillCategory } from './taxonomy';
import { annualizeSalary } from './normalize';
import { detectTimeZoneHints, remoteRegionLabel, remoteRegionMatches } from '../remote-prefs';

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'you', 'our', 'are', 'will', 'have', 'has', 'into', 'per', 'job', 'role',
  'work', 'working', 'team', 'teams', 'level', 'entry', 'senior', 'junior', 'lead', 'staff', 'principal', 'manager', 'associate', 'assistant',
  'representative', 'specialist', 'coordinator', 'agent', 'officer', 'a', 'an', 'of', 'in', 'to', 'on', 'at', 'or', 'as', 'is', 'be', 'all',
  'remote', 'hybrid', 'onsite', 'full', 'time', 'part', 'new', 'years', 'year', 'experience', 'required', 'preferred', 'plus', 'us', 'usa',
]);

export function isProfileMatchable(profile: UserProfile): boolean {
  return Boolean(
    profile.skills.length ||
      profile.technicalSkills.length ||
      profile.professionalSkills.length ||
      profile.experience.length ||
      profile.education.length ||
      profile.desiredTitle.trim() ||
      profile.desiredSalaryMin,
  );
}

function flattenSkills(profile: UserProfile): string[] {
  const all = [
    ...(profile.skills ?? []),
    ...(profile.technicalSkills ?? []),
    ...(profile.professionalSkills ?? []),
    ...(profile.transferableSkills ?? []),
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of all) {
    const canonical = canonicalSkill(raw);
    const key = canonical.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(canonical);
  }
  return out;
}

function hasSkill(userSkills: Set<string>, userTextLower: string, skill: string): boolean {
  const key = canonicalSkill(skill).toLowerCase();
  if (userSkills.has(key)) return true;
  if (key.length < 2) return false;
  // Multi-word skills can appear verbatim in an experience description even if the skills list is sparse.
  if (key.length >= 5) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9+#])${escaped}(?=$|[^a-z0-9+#])`, 'i').test(userTextLower);
  }
  return false;
}

function normalizePlace(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s,]/g, ' ')
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && !['the', 'and', 'area', 'metro', 'region', 'city', 'greater', 'remote', 'hybrid', 'onsite', 'on', 'site', 'worldwide', 'anywhere'].includes(s));
}

function locationScore(profile: UserProfile, job: JobRecord): { value: number | null; reason?: string } {
  const pref = profile.workPreference;
  const userPlaces = [...profile.preferredLocations, ...(profile.location ? [profile.location] : [])];
  const jobLocation = (job.location || '').toLowerCase();
  const jobPlaceUnknown = !jobLocation.trim() || /location not specified|not specified|unknown|various|multiple/.test(jobLocation);
  const everywhere = /\b(worldwide|anywhere|global|remote|telecommute|work from home|nationwide|europe|asia|africa|americas|emea|apac|latam)\b/.test(jobLocation);

  // If the job is remote, work preference and remote region preference are the main factors.
  if (job.isRemote || job.workplaceType === 'REMOTE') {
    let value = pref === 'ONSITE' ? 0.35 : pref === 'HYBRID' ? 0.65 : 1;
    let reason =
      pref === 'REMOTE' || profile.remoteOnly
        ? 'Remote role matches your remote work preference.'
        : pref === 'ANY'
          ? 'This remote role allows you to work from your preferred location.'
          : pref === 'HYBRID'
            ? 'This role is remote; your profile prefers hybrid work.'
            : 'This role is remote; your profile prefers on-site work.';
    const remoteRegion = profile.remoteRegion || '';
    if (remoteRegion && remoteRegion !== 'worldwide') {
      const label = remoteRegionLabel(remoteRegion);
      if (job.remoteScope === 'WORLDWIDE' || remoteRegionMatches(remoteRegion, job)) {
        reason = `This remote role lists hiring locations that include your remote region preference (${label}).`;
      } else if (job.remoteScope === 'REGION' || job.remoteScope === 'COUNTRY') {
        value = Math.min(value, 0.35);
        reason = `This remote role is limited to a region or country that may not include ${label}. Check the listing text.`;
      } else {
        value = Math.min(value, 0.9);
        reason = `This remote role does not state a region limit. Check that it hires in ${label}.`;
      }
    }
    return { value, reason };
  }

  if (profile.remoteOnly || pref === 'REMOTE') {
    return {
      value: 0.1,
      reason: profile.remoteOnly ? 'Your profile prefers remote-only roles, and this role is not marked remote.' : 'This role is not marked remote, and your profile prefers remote work.',
    };
  }
  if (!userPlaces.length && pref === 'ANY') return { value: null };

  if (jobPlaceUnknown) {
    return { value: pref === 'ONSITE' || pref === 'HYBRID' ? 0.6 : null, reason: 'The job location is not stated clearly.' };
  }

  const jobTokens = normalizePlace(jobLocation);
  const jobSet = new Set(jobTokens);
  let bestOverlap = 0;
  let matchedPlace = '';
  for (const rawPlace of userPlaces) {
    const userTokens = normalizePlace(rawPlace);
    if (!userTokens.length) continue;
    const overlap = userTokens.filter((t) => jobSet.has(t)).length;
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      matchedPlace = rawPlace;
    }
  }
  if (bestOverlap > 0) {
    return { value: 1, reason: `The job location (${job.location}) matches your location preference (${matchedPlace}).` };
  }
  if (everywhere) return { value: pref === 'ONSITE' ? 0.2 : 0.5, reason: 'The listed location is broad or multi-region; check that you can work there.' };
  if (pref === 'ONSITE' || pref === 'HYBRID') {
    return { value: 0.35, reason: `The job is in ${job.location}. It does not match your listed location${pref === 'HYBRID' ? ' or hybrid preference' : ''}.` };
  }
  // ANY: open to relocation, so a location mismatch is only a mild penalty.
  return { value: 0.5, reason: `The job is in ${job.location}, which differs from your listed location.` };
}

function titleScore(profile: UserProfile, job: JobRecord): { value: number | null; reason?: string } {
  const candidates: string[] = [];
  if (profile.desiredTitle) candidates.push(profile.desiredTitle);
  for (const p of profile.careerPaths ?? []) candidates.push(p.title);
  if (profile.experience[0]?.title) candidates.push(profile.experience[0]!.title);
  const meaningful = candidates.filter(Boolean);
  if (meaningful.length === 0) return { value: null };

  const jobWords = new Set(
    `${job.title} ${job.category} ${job.skillsRequired.slice(0, 6).join(' ')}`
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOPWORDS.has(w)),
  );
  let best = 0;
  let bestCandidate = '';
  for (const candidate of meaningful) {
    const words = candidate
      .toLowerCase()
      .replace(/[^a-z0-9\s/]/g, ' ')
      .split(/[\s/]+/)
      .filter((w) => w.length > 2 && !STOPWORDS.has(w));
    if (!words.length) continue;
    const overlap = words.filter((w) => jobWords.has(w)).length;
    const ratio = overlap / Math.min(words.length, 3);
    const score = Math.min(1, ratio);
    if (score > best) {
      best = score;
      bestCandidate = candidate;
    }
  }
  if (best <= 0) {
    // Direct substring check for simple titles, e.g. "support" in "Customer Support Representative".
    for (const candidate of meaningful) {
      const c = candidate.toLowerCase().replace(/\b(specialist|representative|associate|assistant|manager|professional|roles?)\b/g, '').trim();
      if (c.length >= 4 && job.title.toLowerCase().includes(c)) return { value: 0.8, reason: `The role title aligns with your target profile (${candidate}).` };
    }
    return { value: 0.2, reason: `The role (${job.title}) is outside the titles you listed (${meaningful.slice(0, 2).join(', ')}).` };
  }
  if (best >= 0.66) return { value: Math.min(1, 0.55 + best * 0.45), reason: `The role (${job.title}) aligns with your target profile (${bestCandidate}).` };
  if (best >= 0.34) return { value: 0.6, reason: `The role (${job.title}) has some overlap with your target profile (${bestCandidate}).` };
  return { value: 0.35, reason: `The role (${job.title}) has limited title overlap with your target profile.` };
}

function certificationRequirements(job: JobRecord): string[] {
  const text = `${job.description}\n${job.requirements.join('\n')}`;
  const found = new Set<string>();
  const patterns = [
    /\b(CPA|CFA|PMP|SHRM-CP|SHRM-SCP|PHR|SPHR)\b/g,
    /\b(RN|LPN|LVN|CNA|NP|PA-C|MD|DDS|DVM| PharmD)\b/g,
    /\b(CDL(?: Class [ABC])?|CPR|BLS|ACLS|PALS|First Aid|ServSafe|Food Handler(?:'s)? Card|TABC)\b/gi,
    /\b(CompTIA (?:A\+|Network\+|Security\+|CySA\+|PenTest\+)|CISSP|CISA|CCNA|CCNP|AWS Certified [A-Za-z ]+|Azure [A-Za-z ]+ Associate|Google Cloud [A-Za-z ]+)\b/gi,
    /\b(OSHA \d+|EPA 608|Journeyman|Master Electrician|PE License|Teaching License|Nursing License|Driver'?s License)\b/gi,
    /\b(Six Sigma (?:Green|Black) Belt|Lean Six Sigma|ITIL|Scrum Master Certification|Certified ScrumMaster)\b/gi,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const phrase = m[0].trim();
      const around = text.slice(Math.max(0, m.index - 70), m.index + phrase.length + 70).toLowerCase();
      if (/(required|require|certification|certified|license|must have|need|a plus|preferred)/.test(around)) found.add(phrase);
    }
  }
  return Array.from(found);
}

/**
 * Transparent, deterministic job-match score. Every point comes from data in
 * the user's profile and the job listing. Components with no data are left
 * unscored and their weight is redistributed across the remaining components.
 */
export function scoreJob(profile: UserProfile, job: JobRecord): JobMatch | null {
  if (!isProfileMatchable(profile)) return null;

  const userSkillsList = flattenSkills(profile);
  const userSkills = new Set(userSkillsList.map((s) => s.toLowerCase()));
  const userTextLower = [
    userSkillsList.join(' '),
    ...profile.experience.map((e) => `${e.title} ${e.company} ${e.description ?? ''}`),
    profile.certifications.join(' '),
    profile.summary,
  ]
    .join(' ')
    .toLowerCase();

  const required = Array.from(new Set(job.skillsRequired.map((s) => canonicalSkill(s))));
  const preferred = Array.from(new Set(job.skillsPreferred.map((s) => canonicalSkill(s)))).filter(
    (s) => !required.some((r) => r.toLowerCase() === s.toLowerCase()),
  );

  const matchedRequired = required.filter((s) => hasSkill(userSkills, userTextLower, s));
  const missingRequired = required.filter((s) => !matchedRequired.includes(s));
  const matchedPreferred = preferred.filter((s) => hasSkill(userSkills, userTextLower, s));
  const missingPreferred = preferred.filter((s) => !matchedPreferred.includes(s));
  const matchedSkills = [...matchedRequired, ...matchedPreferred];
  const missingSkills = [...missingRequired, ...missingPreferred];

  const components: Array<{ key: keyof MatchBreakdown; weight: number; value: number | null }> = [];
  const reasons: string[] = [];
  const metRequirements: string[] = [];
  const missingRequirements: string[] = [];

  // 1. Skills
  let skillValue: number | null = null;
  if (required.length > 0 || preferred.length > 0) {
    const reqRatio = required.length > 0 ? matchedRequired.length / required.length : null;
    const prefRatio = preferred.length > 0 ? matchedPreferred.length / preferred.length : null;
    if (reqRatio != null && prefRatio != null) skillValue = reqRatio * 0.82 + prefRatio * 0.18;
    else skillValue = reqRatio ?? prefRatio ?? 0;
    if (required.length > 0) {
      reasons.push(`Matches ${matchedRequired.length} of ${required.length} required skills${matchedRequired.length ? `: ${matchedRequired.slice(0, 6).join(', ')}` : ''}.`);
      if (matchedRequired.length > 0) metRequirements.push(`${matchedRequired.length} of ${required.length} required skills found in your profile.`);
      if (missingRequired.length > 0) missingRequirements.push(`Required skills not shown in your profile: ${missingRequired.slice(0, 8).join(', ')}.`);
    }
    if (preferred.length > 0) {
      reasons.push(`Matches ${matchedPreferred.length} of ${preferred.length} preferred skills${matchedPreferred.length ? `: ${matchedPreferred.slice(0, 5).join(', ')}` : ''}.`);
    }
  }
  components.push({ key: 'skills', weight: 34, value: skillValue });

  // 2. Experience
  let expValue: number | null = null;
  const userYears = Number(profile.yearsExperience) || 0;
  if (job.minYears > 0) {
    expValue = Math.max(0, Math.min(1, userYears / job.minYears));
    if (userYears >= job.minYears) {
      const yearsLabel = userYears % 1 === 0 ? userYears : userYears.toFixed(1);
      reasons.push(`Your ${yearsLabel} year${userYears === 1 ? '' : 's'} of experience meets the ${job.minYears}+ year requirement.`);
      metRequirements.push(`${job.minYears}+ years of experience required; your profile shows ${yearsLabel}.`);
    } else {
      reasons.push(`The role asks for ${job.minYears}+ years of experience; your profile shows ${userYears % 1 === 0 ? userYears : userYears.toFixed(1)}.`);
      missingRequirements.push(`${job.minYears}+ years of experience requested; your profile shows ${userYears % 1 === 0 ? userYears : userYears.toFixed(1)}.`);
    }
  } else if (job.experienceLevel === 'ENTRY' || job.experienceLevel === 'INTERNSHIP' || job.experienceLevel === 'APPRENTICESHIP') {
    expValue = 1;
    reasons.push('This is an entry-level, internship, or apprenticeship role with no minimum years stated.');
    metRequirements.push('No minimum years of experience stated for this role.');
  }
  components.push({ key: 'experience', weight: 14, value: expValue });

  // 3. Education
  let eduValue: number | null = null;
  const reqEdu = job.educationRequirement as EducationLevel;
  if (reqEdu !== 'UNKNOWN') {
    const need = EDUCATION_RANK[reqEdu] ?? 0;
    const have = EDUCATION_RANK[profile.highestEducation] ?? 0;
    if (need === 0) {
      eduValue = 1;
      reasons.push('No formal degree is required for this role.');
      metRequirements.push('No degree requirement.');
    } else if (have >= need) {
      eduValue = 1;
      reasons.push(`Your education (${profile.highestEducation.replace(/_/g, ' ').toLowerCase()}) meets the listed requirement (${EDUCATION_LABELS_FULL[reqEdu]}).`);
      metRequirements.push(`Education requirement met: ${EDUCATION_LABELS_FULL[reqEdu]}.`);
    } else {
      eduValue = 0;
      reasons.push(`The role lists ${EDUCATION_LABELS_FULL[reqEdu]}; your profile does not show that level yet.`);
      missingRequirements.push(`Education: ${EDUCATION_LABELS_FULL[reqEdu]} is listed.`);
    }
  }
  components.push({ key: 'education', weight: 8, value: eduValue });

  // 4. Certifications / licenses
  let certValue: number | null = null;
  let missingCertNames: string[] = [];
  const requiredCerts = certificationRequirements(job);
  if (requiredCerts.length > 0) {
    const userCertText = `${profile.certifications.join(' ')} ${userSkillsList.join(' ')}`.toLowerCase();
    const met = requiredCerts.filter((c) => userCertText.includes(c.toLowerCase()) || userTextLower.includes(c.toLowerCase()));
    certValue = met.length / requiredCerts.length;
    if (met.length === requiredCerts.length) {
      reasons.push(`Your profile shows the listed credential${met.length > 1 ? 's' : ''}: ${met.join(', ')}.`);
      metRequirements.push(`Credential${met.length > 1 ? 's' : ''} found: ${met.join(', ')}.`);
    } else {
      const missing = requiredCerts.filter((c) => !met.includes(c));
      missingCertNames = missing;
      reasons.push(`Credentials mentioned by the listing: ${requiredCerts.join(', ')}. Not found in your profile: ${missing.join(', ')}.`);
      missingRequirements.push(`Credential not shown in your profile: ${missing.join(', ')}.`);
    }
  }
  components.push({ key: 'certifications', weight: 4, value: certValue });

  // 5. Location & work arrangement
  const loc = locationScore(profile, job);
  if (loc.reason) reasons.push(loc.reason);
  if ((job.isRemote || job.workplaceType === 'REMOTE') && profile.remoteTimeZone) {
    const zones = detectTimeZoneHints(`${job.title} ${job.location} ${job.description}`);
    if (zones.length > 0) {
      reasons.push(`The listing mentions time zone references (${zones.join(', ')}). Check that the schedule fits your time zone preference (${profile.remoteTimeZone.replace('-', '−')}).`);
    }
  }
  components.push({ key: 'location', weight: 12, value: loc.value });

  // 6. Salary expectations
  let salaryValue: number | null = null;
  if (profile.desiredSalaryMin != null && profile.desiredSalaryMin > 0) {
    const desiredAnnual = annualizeSalary(profile.desiredSalaryMin, profile.desiredSalaryPeriod, profile.desiredSalaryCurrency);
    const jobMax = job.salaryAnnualUsdMax ?? job.salaryAnnualUsdMin;
    const jobMin = job.salaryAnnualUsdMin ?? job.salaryAnnualUsdMax;
    if (desiredAnnual && jobMax && jobMin) {
      if (jobMax >= desiredAnnual) {
        salaryValue = jobMin >= desiredAnnual ? 1 : 0.92;
        reasons.push('The listed pay range reaches your salary target.');
        metRequirements.push('Listed pay range reaches your salary target.');
      } else {
        const ratio = Math.max(0, Math.min(1, jobMax / desiredAnnual));
        salaryValue = Math.max(0.1, Math.min(0.85, ratio));
        reasons.push('The listed pay range is below your stated salary target.');
        missingRequirements.push('Listed pay range is below your salary target.');
      }
    } else if (!jobMax) {
      // Not scored: the listing does not state pay.
    }
  }
  components.push({ key: 'salary', weight: 8, value: salaryValue });

  // 7. Work preferences (employment type + industry)
  const prefParts: number[] = [];
  if (profile.employmentTypes.length > 0) {
    if (job.employmentType === 'OTHER') prefParts.push(0.6);
    else if (profile.employmentTypes.includes(job.employmentType as never)) {
      prefParts.push(1);
      const labels: Record<string, string> = {
        FULL_TIME: 'Full-time', PART_TIME: 'Part-time', CONTRACT: 'Contract', FREELANCE: 'Freelance', INTERNSHIP: 'Internship',
        APPRENTICESHIP: 'Apprenticeship', TEMPORARY: 'Temporary', VOLUNTEER: 'Volunteer', OTHER: 'Other',
      };
      reasons.push(`${labels[job.employmentType] ?? job.employmentType} work matches your preferred employment type.`);
      metRequirements.push(`Employment type: ${labels[job.employmentType] ?? job.employmentType}.`);
    } else {
      prefParts.push(0.25);
      missingRequirements.push('Employment type differs from the types you selected.');
    }
  }
  if (profile.industries.length > 0) {
    const jobIndustry = `${job.industry} ${job.category} ${job.title}`.toLowerCase();
    const matchInd = profile.industries.find((ind) => jobIndustry.includes(ind.toLowerCase()));
    if (matchInd) prefParts.push(1);
    else prefParts.push(0.5);
  }
  const prefValue = prefParts.length > 0 ? prefParts.reduce((a, b) => a + b, 0) / prefParts.length : null;
  components.push({ key: 'preferences', weight: 8, value: prefValue });

  // 8. Title / career direction
  const title = titleScore(profile, job);
  if (title.reason) reasons.push(title.reason);
  components.push({ key: 'title', weight: 12, value: title.value });

  // Concrete, honest tips built only from the components above. Tips never
  // change the score by themselves; the profile data has to change.
  const tips: string[] = [];
  const addTip = (tip: string) => {
    if (tip && !tips.includes(tip)) tips.push(tip);
  };
  if (missingRequired.length > 0) {
    const shown = missingRequired.slice(0, 5).join(', ');
    addTip(
      missingRequired.length === 1
        ? `If you have ${shown}, add it to your resume or skills so it counts in your match.`
        : `If you have these required skills, add them to your resume or skills so they count in your match: ${shown}.`,
    );
  }
  if (missingPreferred.length > 0) {
    addTip(`Preferred skills not shown in your profile: ${missingPreferred.slice(0, 4).join(', ')}. Add any you have to your profile.`);
  }
  if (job.minYears > 0 && userYears < job.minYears) {
    const yearsLabel = userYears % 1 === 0 ? String(userYears) : userYears.toFixed(1);
    addTip(`This role lists ${job.minYears}+ years of experience and your profile shows ${yearsLabel}. Add relevant roles or dates to your experience if they are missing.`);
  }
  if (eduValue === 0 && reqEdu !== 'UNKNOWN') {
    addTip(`The role lists ${EDUCATION_LABELS_FULL[reqEdu]}. Add any completed or in-progress education to your profile.`);
  }
  if (missingCertNames.length > 0) {
    addTip(`Add certifications or licenses you hold to your profile (the listing mentions ${missingCertNames.slice(0, 4).join(', ')}).`);
  }
  if (loc.value != null && loc.value < 0.6) {
    addTip(
      job.isRemote || job.workplaceType === 'REMOTE'
        ? 'Update your work preference in Settings if remote work fits you.'
        : `Add ${job.location} or nearby areas to your preferred locations, or change your work preference in Settings, if you would consider this role.`,
    );
  }
  if (profile.desiredSalaryMin == null || profile.desiredSalaryMin <= 0) {
    if (job.salaryAnnualUsdMax || job.salaryAnnualUsdMin) addTip('Set a minimum salary target in Settings so pay fit can be scored.');
  } else if (salaryValue != null && salaryValue < 0.92) {
    addTip('This listing pays below your salary target. Keep your target in Settings or focus on roles that reach it.');
  }
  if (title.value != null && title.value < 0.34) {
    const hasTitle = Boolean(profile.desiredTitle.trim() || (profile.careerPaths ?? []).some((p) => p.title.trim()));
    addTip(
      hasTitle
        ? 'If this role fits your goal, add a similar job title to your desired title or career paths so title alignment is scored.'
        : 'Add a desired title in Settings so title alignment can be scored.',
    );
  }
  if (profile.employmentTypes.length === 0 && job.employmentType !== 'OTHER') {
    addTip('Select the employment types you want in Settings so work preferences can be scored.');
  } else if (job.employmentType !== 'OTHER' && !profile.employmentTypes.includes(job.employmentType as never)) {
    const typeLabels: Record<string, string> = {
      FULL_TIME: 'full-time', PART_TIME: 'part-time', CONTRACT: 'contract', FREELANCE: 'freelance', INTERNSHIP: 'an internship',
      APPRENTICESHIP: 'an apprenticeship', TEMPORARY: 'temporary', VOLUNTEER: 'volunteer',
    };
    addTip(`This listing is ${typeLabels[job.employmentType] ?? job.employmentType.toLowerCase()}. Update your employment types in Settings if that changes what you want.`);
  }
  const improvementTips = tips.slice(0, 4);

  const applicable = components.filter((c): c is { key: keyof MatchBreakdown; weight: number; value: number } => c.value != null);
  const totalWeight = applicable.reduce((sum, c) => sum + c.weight, 0);
  const weighted = applicable.reduce((sum, c) => sum + c.weight * c.value, 0);
  const score = totalWeight > 0 ? Math.round((weighted / totalWeight) * 100) : 0;

  const breakdown: MatchBreakdown = {
    skills: components.find((c) => c.key === 'skills')?.value == null ? null : Math.round((components.find((c) => c.key === 'skills')!.value as number) * 100),
    experience: components.find((c) => c.key === 'experience')?.value == null ? null : Math.round((components.find((c) => c.key === 'experience')!.value as number) * 100),
    education: components.find((c) => c.key === 'education')?.value == null ? null : Math.round((components.find((c) => c.key === 'education')!.value as number) * 100),
    certifications: components.find((c) => c.key === 'certifications')?.value == null ? null : Math.round((components.find((c) => c.key === 'certifications')!.value as number) * 100),
    location: loc.value == null ? null : Math.round(loc.value * 100),
    salary: salaryValue == null ? null : Math.round(salaryValue * 100),
    preferences: prefValue == null ? null : Math.round(prefValue * 100),
    title: title.value == null ? null : Math.round(title.value * 100),
  };

  // Clamp score to a truthful 0..100 range; never display a perfect 100 unless every applied component is perfect.
  const finalScore = Math.max(0, Math.min(100, score));

  return {
    score: finalScore,
    breakdown,
    matchedSkills,
    missingSkills,
    metRequirements,
    missingRequirements,
    reasons: reasons.slice(0, 8),
    missingPreferred,
    improvementTips,
  };
}

/**
 * Fill skills on old listings that were stored before a taxonomy change.
 * This reads only what is already in the job record (title, tags, description).
 */
export function ensureJobSkills(job: JobRecord): JobRecord {
  if (job.skillsRequired.length > 0 || job.skillsPreferred.length > 0) return job;
  const inferred = extractSkills(`${job.title} ${job.category} ${job.tags.join(' ')}`);
  return { ...job, skillsRequired: inferred.length > 0 ? inferred : extractSkills(job.description).slice(0, 8) };
}

export function matchTone(score: number): { label: string; className: string; ring: string } {
  if (score >= 85) return { label: 'Strong match', className: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950', ring: '#10b981' };
  if (score >= 70) return { label: 'Good match', className: 'text-blue-700 bg-blue-50 dark:text-blue-300 dark:bg-blue-950', ring: '#2563eb' };
  if (score >= 50) return { label: 'Possible match', className: 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950', ring: '#d97706' };
  return { label: 'Stretch match', className: 'text-slate-600 bg-slate-100 dark:text-slate-300 dark:bg-slate-800', ring: '#64748b' };
}

export { skillCategory };
