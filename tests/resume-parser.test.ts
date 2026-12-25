import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResumeText } from '../src/lib/resume/parser';
import { buildProfileFromResume } from '../src/lib/schemas';
import { EMPTY_PROFILE } from '../src/lib/types';
import { RESUME_TEXT } from './fixtures';

test('parses contact details, experience, education, skills, and languages from resume text', () => {
  const parsed = parseResumeText(RESUME_TEXT);
  assert.equal(parsed.name, 'ALEX MORGAN');
  assert.equal(parsed.email, 'alex.morgan@example.com');
  assert.match(parsed.phone ?? '', /512/);
  assert.match(parsed.linkedin ?? '', /linkedin\.com\/in\/alexmorgan/i);
  assert.equal(parsed.parseMethod, 'local');

  assert.equal(parsed.experience.length, 2);
  assert.equal(parsed.experience[0]!.title, 'Customer Support Specialist');
  assert.equal(parsed.experience[0]!.company, 'BrightWave Solutions');
  assert.equal(parsed.experience[0]!.current, true);
  assert.equal(parsed.experience[1]!.title, 'Administrative Assistant');
  assert.equal(parsed.experience[1]!.company, 'Lakeside Realty');
  assert.match(parsed.experience[1]!.endDate ?? '', /Dec 2021/i);

  assert.ok(parsed.education.length >= 1);
  assert.equal(parsed.education[0]!.institution, 'Austin Community College');
  assert.equal(parsed.education[0]!.year, '2020');
  assert.equal(parsed.highestEducation, 'ASSOCIATE');

  assert.ok(parsed.skills.length >= 6);
  assert.ok(parsed.skills.includes('Customer Service'));
  assert.ok(parsed.technicalSkills.includes('Zendesk'));
  assert.ok(parsed.yearsExperience >= 3);
  assert.ok(parsed.certifications.length >= 1);
  assert.ok(parsed.languages.length >= 2);
  assert.ok(parsed.languages.some((l) => /spanish/i.test(l)));
  assert.ok(parsed.careerPaths.length >= 1);
  assert.ok(parsed.atsScore >= 0 && parsed.atsScore <= 100);
  assert.ok(parsed.atsScore >= 60, `expected a solid ATS score, got ${parsed.atsScore}`);
});

test('parses an empty or minimal resume without throwing and returns safe defaults', () => {
  for (const input of ['', '   \n  ', 'hello']) {
    const parsed = parseResumeText(input);
    assert.deepEqual(parsed.skills, []);
    assert.deepEqual(parsed.experience, []);
    assert.deepEqual(parsed.education, []);
    assert.deepEqual(parsed.certifications, []);
    assert.deepEqual(parsed.languages, []);
    assert.equal(parsed.yearsExperience, 0);
    assert.equal(parsed.highestEducation, 'UNKNOWN');
    assert.ok(Array.isArray(parsed.atsNotes) && parsed.atsNotes.length > 0);
    assert.ok(parsed.atsScore >= 0 && parsed.atsScore <= 100);
  }
});

test('buildProfileFromResume carries parsed data into the user profile', () => {
  const parsed = parseResumeText(RESUME_TEXT);
  const profile = buildProfileFromResume(parsed, { ...EMPTY_PROFILE, location: 'Austin, TX' });
  assert.equal(profile.location, 'Austin, TX', 'existing profile fields are preserved');
  assert.deepEqual(profile.skills, parsed.skills);
  assert.deepEqual(profile.experience, parsed.experience);
  assert.equal(profile.highestEducation, 'ASSOCIATE');
  assert.equal(profile.yearsExperience, parsed.yearsExperience);
  assert.ok(profile.desiredTitle.length > 0);
});
