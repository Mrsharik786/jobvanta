import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/lib/auth';
import {
  forgotPasswordSchema,
  loginSchema,
  normalizeProfile,
  normalizeSettings,
  registerSchema,
  resetPasswordSchema,
} from '../src/lib/schemas';
import { toCsv } from '../src/lib/csv';
import {
  describeSavedSearch,
  normalizeSavedSearchParams,
  savedSearchCreateSchema,
  savedSearchHref,
  savedSearchUpdateSchema,
} from '../src/lib/saved-searches';
import { EMPTY_PROFILE } from '../src/lib/types';
import {
  buildInterviewIcs,
  candidateSlotActionSchema,
  createInterviewSlotSchema,
  employerSlotActionSchema,
  parseSlotStart,
} from '../src/lib/interview-slots';
import { isReviewableApplication, scorecardInputSchema, shortlistInputSchema } from '../src/lib/scorecards';
import { DEFAULT_AI_LIMITS, limitForPlan, normalizeAILimits, startOfUtcDay } from '../src/lib/ai/limits';

test('registration, login, and reset schemas accept valid input and reject weak input', () => {
  const ok = registerSchema.safeParse({ name: 'Alex Morgan', email: 'Alex@Example.com', password: 'Password1' });
  assert.equal(ok.success, true);
  if (ok.success) {
    assert.equal(ok.data.email, 'alex@example.com');
    assert.equal(ok.data.role, 'USER');
  }
  assert.equal(registerSchema.safeParse({ name: 'Alex', email: 'alex@example.com', password: 'short1' }).success, false);
  assert.equal(registerSchema.safeParse({ name: 'Alex', email: 'alex@example.com', password: 'onlyletters' }).success, false);
  assert.equal(registerSchema.safeParse({ name: 'Alex', email: 'not-an-email', password: 'Password1' }).success, false);
  assert.equal(registerSchema.safeParse({ name: 'Alex', email: 'alex@example.com', password: 'Password1', role: 'ADMIN' }).success, false);

  assert.equal(loginSchema.safeParse({ email: 'USER@Example.com', password: 'x' }).success, true);
  assert.equal(loginSchema.safeParse({ email: 'bad', password: 'x' }).success, false);
  assert.equal(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success, false);

  assert.equal(forgotPasswordSchema.safeParse({ email: 'a@b.co' }).success, true);
  assert.equal(forgotPasswordSchema.safeParse({ email: 'nope' }).success, false);

  const token = 'a'.repeat(32);
  assert.equal(resetPasswordSchema.safeParse({ token, password: 'NewPassword9' }).success, true);
  assert.equal(resetPasswordSchema.safeParse({ token: 'short', password: 'NewPassword9' }).success, false);
  assert.equal(resetPasswordSchema.safeParse({ token, password: 'weak' }).success, false);
});

test('password hashing uses scrypt with a unique salt and verifies correctly', () => {
  const first = hashPassword('CorrectHorse9');
  const second = hashPassword('CorrectHorse9');
  assert.notEqual(first, second, 'salts must make equal passwords hash differently');
  assert.match(first, /^scrypt\$16384\$/);
  assert.equal(verifyPassword('CorrectHorse9', first), true);
  assert.equal(verifyPassword('wrong-password', first), false);
  assert.equal(verifyPassword('CorrectHorse9', 'not-a-hash'), false);
  assert.equal(verifyPassword('CorrectHorse9', ''), false);
});

test('profile and settings normalization fill safe defaults', () => {
  const profile = normalizeProfile({ skills: ['SQL'], workPreference: 'REMOTE' });
  assert.deepEqual(profile.skills, ['SQL']);
  assert.equal(profile.workPreference, 'REMOTE');
  assert.equal(profile.desiredSalaryCurrency, 'USD');
  assert.equal(profile.openToWork, true);
  assert.equal(profile.searchable, false);
  assert.equal(profile.resumeVisibleToEmployers, false);
  assert.deepEqual(normalizeProfile(null), EMPTY_PROFILE);

  const defaults = normalizeSettings({});
  assert.equal(defaults.notifications.frequency, 'INSTANT');
  assert.equal(defaults.notifications.newMatches, true);
  assert.equal(defaults.notifications.savedSearches, true);
  assert.equal(defaults.notifications.email, true);

  const custom = normalizeSettings({ notifications: { frequency: 'WEEKLY', email: false, savedSearches: false } });
  assert.equal(custom.notifications.frequency, 'WEEKLY');
  assert.equal(custom.notifications.email, false);
  assert.equal(custom.notifications.savedSearches, false);
  assert.equal(custom.notifications.messages, true, 'unspecified flags keep their defaults');
});

test('toCsv escapes quotes, commas, newlines, objects, and empty values', () => {
  const csv = toCsv(
    ['a', 'b'],
    [
      ['x,y', 'he said "hi"'],
      ['line1\nline2', null],
      [true, { k: 1 }],
    ],
  );
  assert.equal(
    csv,
    'a,b\r\n"x,y","he said ""hi"""\r\n"line1\nline2",\r\ntrue,"{""k"":1}"\r\n',
  );
  assert.equal(toCsv(['h'], []), 'h\r\n');
});

test('saved-search filter validation whitelists keys and cleans values', () => {
  const filters = normalizeSavedSearchParams({ q: '  nurse  ', country: 'US', currency: 'eur', workplace: 'REMOTE', sort: 'salary' });
  assert.equal(filters.q, 'nurse');
  assert.equal(filters.country, 'us');
  assert.equal(filters.currency, 'EUR');
  assert.equal(filters.workplace, 'REMOTE');
  assert.equal(filters.sort, 'salary');
  assert.deepEqual(filters.employmentTypes, []);
  assert.equal(filters.postedDays, null);

  const stripped = normalizeSavedSearchParams({ q: 'dev', hacker: 'drop table' });
  assert.equal('hacker' in stripped, false, 'unknown keys must be removed');
  assert.equal('password' in stripped, false);

  assert.throws(() => normalizeSavedSearchParams({ country: 'zz' }));
  assert.throws(() => normalizeSavedSearchParams({ q: 'x'.repeat(121) }));
  assert.throws(() => normalizeSavedSearchParams({ currency: 'USDT' }));
  assert.throws(() => normalizeSavedSearchParams({ employmentTypes: ['NOT_A_TYPE'] }));

  assert.equal(savedSearchCreateSchema.safeParse({ name: '', params: {} }).success, false);
  assert.equal(savedSearchCreateSchema.safeParse({ name: 'Remote nursing', params: { workplace: 'REMOTE' } }).success, true);
  assert.equal(savedSearchUpdateSchema.safeParse({ alertsEnabled: false }).success, true);
  assert.equal(savedSearchUpdateSchema.safeParse({ alertsEnabled: 'yes' }).success, false);
});

test('saved-search descriptions and links summarize real filters', () => {
  const chips = describeSavedSearch({
    q: 'nurse',
    workplace: 'REMOTE',
    employmentTypes: ['FULL_TIME'],
    country: 'us',
    currency: 'usd',
    minSalaryAnnual: 80000,
    postedDays: 7,
  });
  assert.ok(chips.some((c) => c.includes('nurse')));
  assert.ok(chips.includes('Remote'));
  assert.ok(chips.includes('Full-time'));
  assert.ok(chips.includes('Country: United States'));
  assert.ok(chips.includes('Paid in USD'));
  assert.ok(chips.some((c) => /pay from \$80,000/i.test(c)));
  assert.ok(chips.some((c) => /posted in last 7 days/i.test(c)));

  assert.deepEqual(describeSavedSearch({}), ['All jobs']);
  assert.deepEqual(describeSavedSearch('garbage'), ['All jobs']);

  const href = savedSearchHref({ q: 'nurse', country: 'us', currency: 'eur', sort: 'salary' });
  assert.ok(href.startsWith('/jobs?'));
  const parsed = new URLSearchParams(href.split('?')[1]);
  assert.equal(parsed.get('q'), 'nurse');
  assert.equal(parsed.get('country'), 'us');
  assert.equal(parsed.get('currency'), 'EUR');
  assert.equal(parsed.get('sort'), 'salary');
});

test('interview slot schemas, date validation, and calendar export', () => {
  const parsed = createInterviewSlotSchema.parse({ startAt: '2026-02-01T10:00:00.000Z' });
  assert.equal(parsed.durationMinutes, 45);
  assert.equal(parsed.mode, 'VIDEO');
  assert.equal(parsed.location, '');
  assert.equal(parsed.note, '');
  assert.equal(createInterviewSlotSchema.safeParse({ startAt: '2026-02-01T10:00:00.000Z', durationMinutes: 5 }).success, false);
  assert.equal(createInterviewSlotSchema.safeParse({ startAt: '2026-02-01T10:00:00.000Z', durationMinutes: 300 }).success, false);
  assert.equal(createInterviewSlotSchema.safeParse({ startAt: '2026-02-01T10:00:00.000Z', mode: 'PIGEON' }).success, false);
  assert.equal(candidateSlotActionSchema.safeParse({ action: 'ACCEPT' }).success, true);
  assert.equal(candidateSlotActionSchema.safeParse({ action: 'DECLINE' }).success, true);
  assert.equal(candidateSlotActionSchema.safeParse({ action: 'MAYBE' }).success, false);
  assert.equal(employerSlotActionSchema.safeParse({ action: 'CANCEL' }).success, true);
  assert.throws(() => parseSlotStart('not-a-date'));

  const slot = {
    id: 'slot-1',
    applicationId: 'app-1',
    createdByUserId: null,
    startAt: new Date('2026-01-15T15:00:00.000Z'),
    durationMinutes: 45,
    mode: 'VIDEO',
    location: 'https://meet.example.com/abc',
    note: 'Bring questions, please',
    status: 'CONFIRMED',
    respondedAt: null,
    createdAt: new Date('2026-01-05T00:00:00.000Z'),
    updatedAt: new Date('2026-01-05T00:00:00.000Z'),
  };
  const ics = buildInterviewIcs({
    slot,
    jobTitle: 'Senior Engineer, Platform',
    companyName: 'Acme; Inc.',
    candidateName: 'Alex Morgan',
  });
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('UID:interview-slot-slot-1@jobvanta'));
  assert.ok(ics.includes('DTSTART:20260115T150000Z'));
  assert.ok(ics.includes('DTEND:20260115T154500Z'));
  assert.ok(ics.includes('STATUS:CONFIRMED'));
  assert.ok(ics.includes('SUMMARY:Interview: Senior Engineer\\, Platform at Acme\\; Inc.'));
  assert.ok(!/\r(?!\n)|(?<!\r)\n/.test(ics), 'calendar lines must use CRLF only');
  for (const line of ics.split('\r\n')) {
    assert.ok(line.length <= 75, `line exceeds 75 characters: ${line.slice(0, 30)}...`);
  }

  const proposed = buildInterviewIcs({
    slot: { ...slot, id: 'slot-2', status: 'PROPOSED', durationMinutes: 30, mode: 'PHONE', location: '', note: '' },
    jobTitle: 'Support Agent',
    companyName: 'Acme',
    candidateName: 'Alex Morgan',
  });
  assert.ok(proposed.includes('STATUS:TENTATIVE'));
  assert.ok(proposed.includes('DTEND:20260115T153000Z'));
  assert.ok(proposed.includes('LOCATION:Phone call interview'));
});

test('scorecard and shortlist validation rules', () => {
  const ok = scorecardInputSchema.safeParse({ rating: 4, recommendation: 'YES', strengths: 'Great support examples', concerns: '' });
  assert.equal(ok.success, true);
  if (ok.success) assert.equal(ok.data.concerns, '');
  assert.equal(scorecardInputSchema.safeParse({ rating: 0, recommendation: 'YES' }).success, false);
  assert.equal(scorecardInputSchema.safeParse({ rating: 6, recommendation: 'YES' }).success, false);
  assert.equal(scorecardInputSchema.safeParse({ rating: 3.5, recommendation: 'YES' }).success, false);
  assert.equal(scorecardInputSchema.safeParse({ rating: 3, recommendation: 'MAYBE' }).success, false);
  assert.equal(scorecardInputSchema.safeParse({ rating: 3, recommendation: 'NO', strengths: 'x'.repeat(2001) }).success, false);
  assert.equal(shortlistInputSchema.safeParse({ shortlisted: true }).success, true);
  assert.equal(shortlistInputSchema.safeParse({}).success, false);
  assert.equal(isReviewableApplication({ status: 'SAVED' }), false);
  assert.equal(isReviewableApplication({ status: 'PLANNING' }), false);
  assert.equal(isReviewableApplication({ status: 'APPLIED' }), true);
  assert.equal(isReviewableApplication({ status: 'HIRED' }), true);
});

test('AI limit configuration normalizes values and selects the plan limit', () => {
  assert.deepEqual(normalizeAILimits(null), DEFAULT_AI_LIMITS);
  assert.deepEqual(normalizeAILimits({}), { freePerDay: 25, proPerDay: 150, adminPerDay: 0 });
  assert.deepEqual(normalizeAILimits({ freePerDay: '10', proPerDay: -5, adminPerDay: 99999, extra: 'ignored' }), {
    freePerDay: 10,
    proPerDay: 0,
    adminPerDay: 10000,
  });
  assert.deepEqual(normalizeAILimits({ freePerDay: 'not-a-number', proPerDay: 77.9 }), {
    freePerDay: 25,
    proPerDay: 77,
    adminPerDay: 0,
  });
  const limits = { freePerDay: 25, proPerDay: 150, adminPerDay: 0 };
  assert.equal(limitForPlan(limits, 'FREE'), 25);
  assert.equal(limitForPlan(limits, 'PRO'), 150);
  assert.equal(limitForPlan(limits, 'ADMIN'), 0);
  assert.equal(limitForPlan(limits, 'UNKNOWN'), 25);
  assert.equal(startOfUtcDay(new Date('2026-03-05T23:30:45.000Z')).toISOString(), '2026-03-05T00:00:00.000Z');
});
