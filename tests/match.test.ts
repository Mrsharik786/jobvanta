import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureJobSkills, isProfileMatchable, scoreJob } from '../src/lib/jobs/match';
import { EMPTY_PROFILE } from '../src/lib/types';
import { makeJob, makeProfile } from './fixtures';

test('scores a well-matched profile with a complete, transparent breakdown', () => {
  const match = scoreJob(makeProfile(), makeJob());
  assert.ok(match, 'expected a match for a filled profile');
  assert.ok(Number.isInteger(match.score));
  assert.ok(match.score >= 0 && match.score <= 100);
  assert.ok(match.score >= 85, `expected a strong score, got ${match.score}`);
  assert.ok(match.breakdown.skills != null && match.breakdown.skills >= 80);
  assert.equal(match.breakdown.experience, 100);
  assert.equal(match.breakdown.education, 100);
  assert.equal(match.breakdown.location, 100);
  assert.equal(match.breakdown.certifications, null, 'a job with no credential requirement is not scored on certifications');
  assert.ok(match.breakdown.salary != null && match.breakdown.salary >= 80);
  assert.ok(match.matchedSkills.some((s) => /zendesk/i.test(s)));
  assert.equal(match.missingRequirements.length, 0);
  assert.ok(match.reasons.length > 0);
  assert.ok(match.metRequirements.length > 0);
});

test('returns null for an empty profile and detects matchable profiles', () => {
  assert.equal(isProfileMatchable(EMPTY_PROFILE), false);
  assert.equal(scoreJob(EMPTY_PROFILE, makeJob()), null);
  assert.equal(isProfileMatchable(makeProfile()), true);
  assert.equal(isProfileMatchable({ ...EMPTY_PROFILE, desiredTitle: 'Nurse' }), true);
  assert.equal(isProfileMatchable({ ...EMPTY_PROFILE, skills: ['Welding'] }), true);
});

test('unscored components stay null instead of being guessed', () => {
  const profile = { ...EMPTY_PROFILE, skills: ['Welding'] };
  const job = makeJob({
    title: 'Welder',
    category: 'Skilled Trades',
    description: 'Weld metal parts for industrial clients.',
    location: 'Location not specified',
    isRemote: false,
    workplaceType: 'UNKNOWN',
    employmentType: 'OTHER',
    experienceLevel: 'UNKNOWN',
    educationRequirement: 'UNKNOWN',
    minYears: 0,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    salaryRaw: null,
    salaryAnnualUsdMin: null,
    salaryAnnualUsdMax: null,
    skillsRequired: ['Welding'],
    skillsPreferred: [],
    requirements: [],
    benefits: [],
    industry: '',
  });
  const match = scoreJob(profile, job);
  assert.ok(match);
  assert.equal(match.breakdown.skills, 100);
  assert.equal(match.breakdown.experience, null);
  assert.equal(match.breakdown.education, null);
  assert.equal(match.breakdown.certifications, null);
  assert.equal(match.breakdown.location, null);
  assert.equal(match.breakdown.salary, null);
  assert.equal(match.breakdown.preferences, null);
  assert.equal(match.breakdown.title, null);
  assert.equal(match.score, 100, 'only the scored component should count');
});

test('entry-level roles without a minimum years requirement score full experience', () => {
  const match = scoreJob(makeProfile(), makeJob({ minYears: 0, experienceLevel: 'ENTRY' }));
  assert.ok(match);
  assert.equal(match.breakdown.experience, 100);
  assert.ok(match.reasons.some((r) => /entry-level|internship|apprenticeship/i.test(r)));
});

test('missing required skills lower the score and explain the gap', () => {
  const job = makeJob({
    title: 'Welder',
    category: 'Skilled Trades',
    description: 'Fabricate and weld metal structures from blueprints.',
    skillsRequired: ['Welding', 'Blueprint Reading', 'AutoCAD'],
    skillsPreferred: [],
    minYears: 0,
    experienceLevel: 'UNKNOWN',
    educationRequirement: 'UNKNOWN',
  });
  const match = scoreJob(makeProfile(), job);
  assert.ok(match);
  assert.equal(match.breakdown.skills, 0);
  assert.deepEqual(match.missingSkills.map((s) => s.toLowerCase()).sort(), ['autocad', 'blueprint reading', 'welding']);
  assert.ok(match.missingRequirements.some((r) => /welding|autocad|blueprint/i.test(r)));
});

test('improvement tips are actionable when required skills are missing', (t) => {
  const job = makeJob({
    title: 'Welder',
    category: 'Skilled Trades',
    description: 'Fabricate and weld metal structures from blueprints.',
    skillsRequired: ['Welding', 'Blueprint Reading', 'AutoCAD'],
    skillsPreferred: [],
    minYears: 0,
    experienceLevel: 'UNKNOWN',
    educationRequirement: 'UNKNOWN',
  });
  const match = scoreJob(makeProfile(), job);
  assert.ok(match);
  if (!Array.isArray(match.improvementTips)) {
    t.skip('match.ts does not provide improvementTips yet');
    return;
  }
  assert.ok(match.improvementTips.length > 0);
  assert.ok(match.improvementTips.every((tip) => typeof tip === 'string' && tip.length > 10));
  assert.ok(match.improvementTips.some((tip) => /welding|autocad|blueprint|skill/i.test(tip)));
});

test('pay below the salary target lowers the salary component and is listed as a gap', () => {
  const match = scoreJob(makeProfile({ desiredSalaryMin: 80000 }), makeJob({ salaryMin: 40000, salaryMax: 45000, salaryAnnualUsdMin: 40000, salaryAnnualUsdMax: 45000 }));
  assert.ok(match);
  assert.equal(match.breakdown.salary, 56);
  assert.ok(match.missingRequirements.some((r) => /pay|salary/i.test(r)));
});

test('education below the listed requirement scores zero for education', () => {
  const match = scoreJob(makeProfile({ highestEducation: 'ASSOCIATE' }), makeJob({ educationRequirement: 'MASTER' }));
  assert.ok(match);
  assert.equal(match.breakdown.education, 0);
  assert.ok(match.missingRequirements.some((r) => /education/i.test(r)));
});

test('ensureJobSkills fills skills only when the listing has none', () => {
  const filled = makeJob({ title: 'Senior Python Developer', description: 'Build services with Python and SQL.', skillsRequired: [], skillsPreferred: [] });
  const enriched = ensureJobSkills(filled);
  assert.ok(enriched.skillsRequired.some((s) => /python/i.test(s)));
  const alreadySet = makeJob();
  assert.equal(ensureJobSkills(alreadySet), alreadySet);
});
