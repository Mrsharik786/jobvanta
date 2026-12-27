import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectTimeZoneHints,
  explainRemoteScope,
  inferRemoteScope,
  remoteRegionMatches,
  remoteWorkFit,
  timeZoneOverlapMatches,
  timeZoneSqlPattern,
  REMOTE_SCOPE_OPTIONS,
  REMOTE_TIMEZONE_OPTIONS,
  isValidRemoteRegion,
  isValidRemoteTimeZone,
} from '../src/lib/remote-prefs';
import { buildDedupeKey, companyKey, companySlug, hasSameSourceDuplicates, pickCrossSourcePrimary } from '../src/lib/company';
import { normalizeJob } from '../src/lib/jobs/normalize';
import { scoreJob } from '../src/lib/jobs/match';
import { emailAllowedBySettings, jobReportSchema, normalizeProfile, normalizeSettings } from '../src/lib/schemas';
import { buildWeeklyRemoteDigest, createDigestUnsubscribeToken, orderDigestJobs, verifyDigestUnsubscribeToken } from '../src/lib/nomad-digest';
import { emailFailureMessage, listUnsubscribeHeaders, sendEmailResult } from '../src/lib/email';
import { isUpdateDue, normalizeUpdaterLastRun } from '../src/lib/jobs/updater';
import { describeSavedSearch, normalizeSavedSearchParams } from '../src/lib/saved-searches';
import { parseRemoteOkJobs } from '../src/lib/jobs/adapters/remoteok';
import { parseHimalayasJobs } from '../src/lib/jobs/adapters/himalayas';
import { parseWwrItems, parseWwrXml } from '../src/lib/jobs/adapters/weworkremotely';
import { buildNomadSearchParams, nomadAlertName, nomadQueryString, nomadSavedSearchParams, applyNomadCategory } from '../src/lib/nomad-shared';
import { nomadFiltersFromQuery } from '../src/lib/nomad';
import { makeJob, makeProfile } from './fixtures';
import { EMPTY_PROFILE } from '../src/lib/types';

test('inferRemoteScope reads clear remote eligibility from location text', () => {
  assert.equal(inferRemoteScope({ location: 'Worldwide' }), 'WORLDWIDE');
  assert.equal(inferRemoteScope({ location: 'Anywhere in the World' }), 'WORLDWIDE');
  assert.equal(inferRemoteScope({ location: 'Remote - US' }), 'COUNTRY');
  assert.equal(inferRemoteScope({ location: 'US Only' }), 'COUNTRY');
  assert.equal(inferRemoteScope({ location: 'UK Only' }), 'COUNTRY');
  assert.equal(inferRemoteScope({ location: 'Remote, Canada' }), 'COUNTRY');
  assert.equal(inferRemoteScope({ location: 'Europe Only' }), 'REGION');
  assert.equal(inferRemoteScope({ location: 'EMEA' }), 'REGION');
  assert.equal(inferRemoteScope({ location: 'USA, Canada, Europe, APAC' }), 'REGION');
  assert.equal(inferRemoteScope({ location: 'Remote' }), 'UNKNOWN');
  assert.equal(inferRemoteScope({ location: 'Remote', description: 'A great remote role.' }), 'UNKNOWN');
});

test('inferRemoteScope only uses clear hiring statements from the description', () => {
  assert.equal(inferRemoteScope({ location: 'Remote', description: 'You can work from anywhere in the world.' }), 'WORLDWIDE');
  assert.equal(inferRemoteScope({ location: 'Remote', description: 'You must be based in the United Kingdom.' }), 'COUNTRY');
  assert.equal(inferRemoteScope({ location: 'Remote', description: 'Candidates must reside in the US.' }), 'COUNTRY');
  assert.equal(inferRemoteScope({ location: 'Remote', description: 'We are hiring in Europe only.' }), 'REGION');
  // Company facts and broad marketing are not treated as hiring limits.
  assert.equal(inferRemoteScope({ location: 'Remote', description: 'Our customers are worldwide and we are based in the US.' }), 'UNKNOWN');
});

test('normalizeJob stores remote scope for remote listings and leaves on-site roles unknown', () => {
  const remote = normalizeJob({
    source: 'test', sourceName: 'Test', sourceId: 'r1',
    sourceUrl: 'https://x.test/job/1', applicationUrl: 'https://x.test/job/1',
    title: 'Support Specialist', companyName: 'Acme',
    description: 'Fully remote role. Work from anywhere in the world.',
    location: 'Remote',
  });
  assert.equal(remote.workplaceType, 'REMOTE');
  assert.equal(remote.remoteScope, 'WORLDWIDE');

  const office = normalizeJob({
    source: 'test', sourceName: 'Test', sourceId: 'r2',
    sourceUrl: 'https://x.test/job/2', applicationUrl: 'https://x.test/job/2',
    title: 'Warehouse Associate', companyName: 'Boxes Co',
    description: 'Work on-site in our Columbus warehouse.', location: 'Columbus, OH',
  });
  assert.equal(office.workplaceType, 'ONSITE');
  assert.equal(office.remoteScope, 'UNKNOWN');
});

test('remoteRegionMatches checks the user region against listing text', () => {
  assert.equal(remoteRegionMatches('us', { location: 'Remote - US' }), true);
  assert.equal(remoteRegionMatches('us', { location: 'Austin, TX' }), true);
  assert.equal(remoteRegionMatches('eu', { location: 'Europe Only' }), true);
  assert.equal(remoteRegionMatches('eu', { location: 'US Only' }), false);
  assert.equal(remoteRegionMatches('in', { location: 'Remote', description: 'Open to candidates in India.' }), true);
  assert.equal(remoteRegionMatches('us', { location: 'Remote', remoteScope: 'WORLDWIDE' }), true);
  assert.equal(remoteRegionMatches('worldwide', { location: 'US Only' }), true);
});

test('detectTimeZoneHints finds written time zone references only', () => {
  const hints = detectTimeZoneHints('You will work with a team across CET and EST. Some overlap with PST is helpful.');
  assert.ok(hints.includes('CET'));
  assert.ok(hints.includes('EST'));
  assert.ok(hints.includes('PST'));
  assert.deepEqual(detectTimeZoneHints('A remote role with flexible hours.'), []);
});

test('remote preference options and validation are safe', () => {
  assert.equal(REMOTE_SCOPE_OPTIONS[0]!.value, '');
  assert.ok(REMOTE_SCOPE_OPTIONS.some((o) => o.value === 'WORLDWIDE'));
  assert.equal(isValidRemoteRegion(''), true);
  assert.equal(isValidRemoteRegion('eu'), true);
  assert.equal(isValidRemoteRegion('moon'), false);
  assert.equal(isValidRemoteTimeZone('UTC+2'), true);
  assert.equal(isValidRemoteTimeZone('UTC+99'), false);
  assert.ok(REMOTE_TIMEZONE_OPTIONS.some((o) => o.value === 'UTC-8'));
});

test('normalizeProfile fills remote preference defaults and rejects invalid values', () => {
  const defaults = normalizeProfile({ skills: ['Excel'] });
  assert.equal(defaults.remoteOnly, false);
  assert.equal(defaults.remoteRegion, '');
  assert.equal(defaults.remoteTimeZone, '');

  const saved = normalizeProfile({ remoteOnly: true, remoteRegion: 'eu', remoteTimeZone: 'UTC+1' });
  assert.equal(saved.remoteOnly, true);
  assert.equal(saved.remoteRegion, 'eu');
  assert.equal(saved.remoteTimeZone, 'UTC+1');

  const bad = normalizeProfile({ remoteOnly: false, remoteRegion: 'nowhere', remoteTimeZone: 'UTC+99' });
  assert.equal(bad.remoteRegion, '');
  assert.equal(bad.remoteTimeZone, '');
});

test('remote preferences and remote scope shape match scores honestly', () => {
  const remoteJob = makeJob({ isRemote: true, workplaceType: 'REMOTE', location: 'Remote', remoteScope: 'UNKNOWN' });

  const onSiteWithRemoteOnly = scoreJob(makeProfile({ remoteOnly: true }), makeJob({ skillsRequired: ['Customer Service', 'CRM', 'Zendesk'] }));
  assert.ok(onSiteWithRemoteOnly);
  assert.equal(onSiteWithRemoteOnly.breakdown.location, 10);
  assert.ok(onSiteWithRemoteOnly.reasons.some((r) => /remote-only/i.test(r)));

  const remoteForRemoteOnly = scoreJob(makeProfile({ remoteOnly: true }), remoteJob);
  assert.ok(remoteForRemoteOnly);
  assert.equal(remoteForRemoteOnly.breakdown.location, 100);

  const europeJob = makeJob({ ...remoteJob, location: 'Europe Only', remoteScope: 'REGION' });
  const regionMatch = scoreJob(makeProfile({ remoteRegion: 'eu' }), europeJob);
  assert.ok(regionMatch);
  assert.equal(regionMatch.breakdown.location, 100);
  assert.ok(regionMatch.reasons.some((r) => /Europe/.test(r)));

  const usJob = makeJob({ ...remoteJob, location: 'US Only', remoteScope: 'COUNTRY' });
  const regionMismatch = scoreJob(makeProfile({ remoteRegion: 'eu' }), usJob);
  assert.ok(regionMismatch);
  assert.equal(regionMismatch.breakdown.location, 35);

  const unknownScope = scoreJob(makeProfile({ remoteRegion: 'eu' }), remoteJob);
  assert.ok(unknownScope);
  assert.equal(unknownScope.breakdown.location, 90);

  const tzProfile = makeProfile({ remoteTimeZone: 'UTC+2' });
  const tzJob = makeJob({ ...remoteJob, description: `${remoteJob.description} The team works across CET and EST.` });
  const tzMatch = scoreJob(tzProfile, tzJob);
  assert.ok(tzMatch);
  assert.ok(tzMatch.reasons.some((r) => /time zone/i.test(r) && /UTC\+2/.test(r)));
});

test('Remote OK parser skips the legal notice and reads region-limited roles', () => {
  const rows = [
    { legal: 'API terms' } as never,
    {
      id: '999',
      slug: 'support-role',
      date: '2026-12-24T10:40:20+00:00',
      company: 'Help Inc',
      position: 'Customer Support Specialist',
      tags: ['support', 'customer support'],
      description: '<p>Remote customer support role using Zendesk.</p>',
      location: 'UK Only',
      salary_min: 40000,
      salary_max: 55000,
      apply_url: 'https://remoteok.com/remote-jobs/999',
      url: 'https://remoteok.com/remote-jobs/999',
    },
  ];
  const jobs = parseRemoteOkJobs(rows, 10);
  assert.equal(jobs.length, 1);
  const job = jobs[0]!;
  assert.equal(job.source, 'remoteok');
  assert.equal(job.companyName, 'Help Inc');
  assert.equal(job.location, 'UK Only');
  assert.equal(job.remoteScope, 'COUNTRY');
  assert.equal(job.salaryCurrency, 'USD');
  assert.equal(job.salaryPeriod, 'YEAR');
  assert.equal(job.salaryAnnualUsdMin, 40000);
  assert.equal(job.salaryAnnualUsdMax, 55000);
});

test('Himalayas parser maps restrictions, seniority, and pay', () => {
  const jobs = parseHimalayasJobs(
    [
      {
        title: 'Senior Support Engineer',
        companyName: 'Supportly',
        employmentType: 'Full Time',
        minSalary: 80000,
        maxSalary: 100000,
        salaryPeriod: 'annual',
        seniority: ['Senior'],
        currency: 'USD',
        locationRestrictions: ['United States'],
        parentCategories: ['Customer Service'],
        categories: ['Technical-Support'],
        description: '<p>Remote role. You must be based in the United States.</p>',
        pubDate: 1798189853,
        applicationLink: 'https://himalayas.app/companies/supportly/jobs/senior-support-engineer',
        guid: 'https://himalayas.app/companies/supportly/jobs/senior-support-engineer',
      },
    ],
    10,
  );
  assert.equal(jobs.length, 1);
  const job = jobs[0]!;
  assert.equal(job.source, 'himalayas');
  assert.equal(job.experienceLevel, 'SENIOR');
  assert.equal(job.remoteScope, 'COUNTRY');
  assert.equal(job.salaryMin, 80000);
  assert.equal(job.salaryPeriod, 'YEAR');
  assert.equal(job.employmentType, 'FULL_TIME');
});

test('We Work Remotely parser reads RSS items with escaped HTML', () => {
  const xml = `<rss><channel><item>
    <title>Lemon.io: Senior React Developer</title>
    <region>Anywhere in the World</region>
    <country></country>
    <skills>React, TypeScript, and Node.js</skills>
    <category>Full-Stack Programming</category>
    <type>Full-Time</type>
    <description>&lt;p&gt;Build web apps with &lt;strong&gt;React&lt;/strong&gt;.&lt;/p&gt;</description>
    <pubDate>Tue, 22 Dec 2026 18:58:07 +0000</pubDate>
    <guid>https://weworkremotely.com/remote-jobs/lemon-io-senior-react-developer</guid>
    <link>https://weworkremotely.com/remote-jobs/lemon-io-senior-react-developer?utm_source=rss</link>
  </item></channel></rss>`;
  const items = parseWwrXml(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0]!.title, 'Lemon.io: Senior React Developer');
  assert.ok(items[0]!.description?.includes('<p>'));
  const jobs = parseWwrItems(items, 10);
  assert.equal(jobs.length, 1);
  const job = jobs[0]!;
  assert.equal(job.source, 'weworkremotely');
  assert.equal(job.companyName, 'Lemon.io');
  assert.equal(job.title, 'Senior React Developer');
  assert.equal(job.location, 'Worldwide');
  assert.equal(job.remoteScope, 'WORLDWIDE');
  assert.equal(job.employmentType, 'FULL_TIME');
  assert.ok(job.description.includes('React'));
  assert.ok(!job.description.includes('<strong>'));
});

test('Nomad country, currency, scope, and company filters carry through to search and saved alerts', () => {
  const filters = applyNomadCategory('entry', {
    q: 'support',
    company: 'Supportly',
    scope: 'COUNTRY',
    country: 'us',
    currency: 'usd',
    location: 'Remote',
  });
  assert.equal(filters.company, 'Supportly');
  assert.equal(filters.scope, 'COUNTRY');
  assert.equal(filters.country, 'us');
  assert.equal(filters.currency, 'USD');
  assert.deepEqual(filters.experienceLevels, ['ENTRY', 'INTERNSHIP', 'APPRENTICESHIP']);

  const params = buildNomadSearchParams(filters);
  assert.equal(params.workplace, 'REMOTE');
  assert.equal(params.company, 'Supportly');
  assert.equal(params.remoteScope, 'COUNTRY');
  assert.equal(params.country, 'us');
  assert.equal(params.currency, 'USD');

  const parsed = nomadFiltersFromQuery(
    new URLSearchParams('workplace=ONSITE&company=Supportly&scope=REGION&country=de&currency=eur&category=entry'),
  );
  assert.equal(parsed.company, 'Supportly');
  assert.equal(parsed.scope, 'REGION');
  assert.equal(parsed.country, 'de');
  assert.equal(parsed.currency, 'EUR');
  const parsedParams = buildNomadSearchParams(parsed);
  assert.equal(parsedParams.workplace, 'REMOTE');
  assert.equal(parsedParams.remoteScope, 'REGION');

  const invalid = nomadFiltersFromQuery(new URLSearchParams('scope=MOON&country=zz&currency=12'));
  assert.equal(invalid.scope, '');
  assert.equal(invalid.country, '');
  assert.equal(invalid.currency, '');

  const saved = nomadSavedSearchParams(filters);
  assert.equal(saved.workplace, 'REMOTE');
  assert.equal(saved.company, 'Supportly');
  assert.equal(saved.remoteScope, 'COUNTRY');
  assert.ok(describeSavedSearch(saved).some((chip) => /Remote eligibility: Country only/.test(chip)));
  assert.ok(describeSavedSearch(saved).some((chip) => /Company: Supportly/.test(chip)));

  const alertName = nomadAlertName(filters);
  assert.ok(alertName.includes('Entry-level remote jobs'));
  assert.ok(alertName.includes('Supportly'));
  assert.ok(alertName.length <= 80);

  const validated = normalizeSavedSearchParams(saved as unknown);
  assert.equal(validated.company, 'Supportly');
  assert.equal(validated.remoteScope, 'COUNTRY');
  assert.ok(describeSavedSearch(validated).some((chip) => /Remote eligibility/.test(chip)));
});

test('EMPTY_PROFILE includes remote preference defaults', () => {
  assert.equal(EMPTY_PROFILE.remoteOnly, false);
  assert.equal(EMPTY_PROFILE.remoteRegion, '');
  assert.equal(EMPTY_PROFILE.remoteTimeZone, '');
});

test('explainRemoteScope shows the listing words behind the label', () => {
  const location = explainRemoteScope({ location: 'US Only', description: '' });
  assert.equal(location.scope, 'COUNTRY');
  assert.equal(location.source, 'location');
  assert.equal(location.evidence, 'US Only');

  const desc = explainRemoteScope({ location: 'Remote', description: 'About us. We are hiring worldwide for this role. Apply now.' });
  assert.equal(desc.scope, 'WORLDWIDE');
  assert.equal(desc.source, 'description');
  assert.ok(desc.evidence?.includes('hiring worldwide'));

  const none = explainRemoteScope({ location: 'Remote', description: 'A great remote role.' });
  assert.equal(none.scope, 'UNKNOWN');
  assert.equal(none.evidence, null);
  assert.equal(none.source, null);
});

test('work-from country check reads eligibility and region text', () => {
  const usOnly = { location: 'US Only', remoteScope: 'COUNTRY' as const, description: '' };
  assert.equal(remoteWorkFit(usOnly, 'us'), 'ELIGIBLE');
  assert.equal(remoteWorkFit(usOnly, 'fr'), null);

  assert.equal(remoteWorkFit({ location: 'Remote', remoteScope: 'UNKNOWN', description: '' }, 'fr'), 'CHECK');
  assert.equal(remoteWorkFit({ location: 'Worldwide', remoteScope: 'WORLDWIDE', description: '' }, 'in'), 'ELIGIBLE');

  const europe = { location: 'Europe Only', remoteScope: 'REGION' as const, description: '' };
  assert.equal(remoteWorkFit(europe, 'fr'), 'ELIGIBLE');
  assert.equal(remoteWorkFit(europe, 'in'), null);

  const northAmerica = { location: 'North America', remoteScope: 'REGION' as const, description: '' };
  assert.equal(remoteWorkFit(northAmerica, 'us'), 'ELIGIBLE');
  assert.equal(remoteWorkFit({ location: 'US Only', remoteScope: 'COUNTRY', description: '' }, 'zz'), null);
});

test('time zone overlap matches written time zones within two hours', () => {
  assert.equal(timeZoneOverlapMatches('UTC+2', 'Team overlaps 4 hours with CET'), true);
  assert.equal(timeZoneOverlapMatches('UTC+2', 'Must work PST hours'), false);
  assert.equal(timeZoneOverlapMatches('UTC+2', 'We use UTC+4'), true);
  assert.equal(timeZoneOverlapMatches('UTC+2', 'We use UTC+5'), false);
  assert.equal(timeZoneOverlapMatches('', 'CET'), false);

  const pattern = timeZoneSqlPattern('UTC+2');
  assert.ok(pattern);
  const re = new RegExp(pattern!, 'i');
  assert.equal(re.test('Overlap with CET is required'), true);
  assert.equal(re.test('Must work UTC+03:00'), true);
  assert.equal(re.test('Must work UTC+9'), false);
  assert.equal(re.test('PST only'), false);
  assert.equal(timeZoneSqlPattern('not a zone'), null);
});

test('duplicate key merges cross-source wording but keeps different roles apart', () => {
  assert.equal(
    buildDedupeKey('Acme, Inc.', 'Support Specialist (Remote)', 'Remote'),
    buildDedupeKey('acme.com', 'Support Specialist', 'Worldwide'),
  );
  assert.equal(
    buildDedupeKey('Acme', 'Customer Support', 'United States'),
    buildDedupeKey('Acme Inc', 'Customer Support', 'US Only'),
  );
  assert.notEqual(
    buildDedupeKey('Linear', 'Product Designer', 'Europe'),
    buildDedupeKey('Linear', 'Product Designer', 'North America'),
  );
  assert.notEqual(buildDedupeKey('Acme', 'Senior Developer', 'Remote'), buildDedupeKey('Acme', 'Developer', 'Remote'));
  assert.equal(companyKey('Teleperformance.com'), 'teleperformance');
  assert.equal(companySlug('Acme, Inc.'), 'acme');

  // Remote words must not erase a named country or region from the key.
  assert.equal(buildDedupeKey('Acme', 'Support', 'Remote - US'), buildDedupeKey('Acme', 'Support', 'US Only'));
  assert.equal(buildDedupeKey('Acme', 'Support', 'US Remote'), buildDedupeKey('Acme', 'Support', 'Remote - US'));
  assert.notEqual(buildDedupeKey('Linear', 'Product Designer', 'Remote - US'), buildDedupeKey('Linear', 'Product Designer', 'Remote - Europe'));
  assert.notEqual(buildDedupeKey('Linear', 'Product Designer', 'Remote - EMEA'), buildDedupeKey('Linear', 'Product Designer', 'Remote - APAC'));
  assert.equal(buildDedupeKey('Acme', 'Support', 'Remote'), buildDedupeKey('Acme', 'Support', 'Work from anywhere'));

  // Only copies from another source can hide a listing as a duplicate.
  assert.equal(pickCrossSourcePrimary([{ source: 'remoteok' }], 'remoteok'), null);
  assert.deepEqual(pickCrossSourcePrimary([{ source: 'remoteok' }, { source: 'himalayas' }], 'remoteok'), { source: 'himalayas' });
  assert.equal(hasSameSourceDuplicates(['remoteok', 'himalayas']), false);
  assert.equal(hasSameSourceDuplicates(['remoteok', 'himalayas', 'remoteok']), true);
});

test('work-from and time zone filters round-trip and saved alerts describe them', () => {
  const filters = applyNomadCategory('all', { workFrom: 'fr', timeZone: 'UTC+2' });
  assert.equal(filters.workFrom, 'fr');
  assert.equal(filters.timeZone, 'UTC+2');
  const params = buildNomadSearchParams(filters);
  assert.equal(params.workplace, 'REMOTE');
  assert.equal(params.workFrom, 'fr');
  assert.equal(params.timeZone, 'UTC+2');

  const parsed = nomadFiltersFromQuery(new URLSearchParams('workFrom=fr&tz=UTC%2B2'));
  assert.equal(parsed.workFrom, 'fr');
  assert.equal(parsed.timeZone, 'UTC+2');
  // A hand-typed URL turns "+" into a space. Accept it.
  const typed = nomadFiltersFromQuery(new URLSearchParams('tz=UTC+2'));
  assert.equal(typed.timeZone, 'UTC+2');
  const back = nomadFiltersFromQuery(new URLSearchParams(nomadQueryString(parsed)));
  assert.equal(back.workFrom, 'fr');
  assert.equal(back.timeZone, 'UTC+2');

  const saved = nomadSavedSearchParams(filters);
  assert.equal(saved.workFrom, 'fr');
  assert.equal(saved.timeZone, 'UTC+2');
  const chips = describeSavedSearch(saved);
  assert.ok(chips.some((chip) => chip.includes('Can apply from France')));
  assert.ok(chips.some((chip) => chip.includes('Time zone overlap: UTC+2')));

  const validated = normalizeSavedSearchParams(saved as unknown);
  assert.equal(validated.workFrom, 'fr');
  assert.equal(validated.timeZone, 'UTC+2');
  assert.throws(() => normalizeSavedSearchParams({ workplace: 'REMOTE', workFrom: 'zz' }));
  assert.throws(() => normalizeSavedSearchParams({ workplace: 'REMOTE', timeZone: 'Mars' }));

  const invalid = nomadFiltersFromQuery(new URLSearchParams('workFrom=zz&tz=Mars'));
  assert.equal(invalid.workFrom, '');
  assert.equal(invalid.timeZone, '');
  assert.equal(jobReportSchema.safeParse({ reason: 'REMOTE_LABEL', details: 'Suggested label: Worldwide.' }).success, true);
});

test('weekly remote digest adds pay notes, top companies, HTML, and a signed unsubscribe link', () => {
  const unsubscribeUrl = 'https://jobvanta.test/api/nomad/digest/unsubscribe?token=abc';
  const email = buildWeeklyRemoteDigest({
    userName: 'Sam <script>',
    appUrl: 'https://jobvanta.test',
    unsubscribeUrl,
    topCompanies: [
      { name: 'Acme', count: 3 },
      { name: 'Beta & Co', count: 1 },
    ],
    jobs: [
      {
        id: 'job-1',
        title: 'Support Specialist',
        companyName: 'Acme',
        location: 'Worldwide',
        remoteScope: 'WORLDWIDE',
        sourceName: 'Remote OK',
        discoveredAt: '2026-12-20T00:00:00.000Z',
        salaryMin: 60000,
        salaryMax: 80000,
        salaryCurrency: 'USD',
        salaryPeriod: 'YEAR',
      },
      {
        id: 'job-2',
        title: 'Developer',
        companyName: 'Beta & Co',
        location: 'Remote',
        remoteScope: 'UNKNOWN',
        sourceName: 'Himalayas',
        discoveredAt: '2026-12-21T00:00:00.000Z',
      },
    ],
  });
  assert.ok(email.text.includes('Pay stated: $60,000 – $80,000/yr'));
  assert.ok(email.text.includes('Top remote-hiring companies this week:'));
  assert.ok(email.text.includes('Acme (3 new remote roles)'));
  assert.ok(email.text.includes('Beta & Co (1 new remote role)'));
  assert.ok(email.text.includes(unsubscribeUrl));
  assert.ok(email.html.includes('<!doctype html>'));
  assert.ok(email.html.includes('Pay stated: $60,000 – $80,000/yr'));
  assert.ok(email.html.includes('Top remote-hiring companies this week'));
  assert.ok(email.html.includes('Acme <span style="color:#64748b">(3)</span>'));
  assert.ok(email.html.includes('Beta &amp; Co'));
  assert.ok(email.html.includes('href="https://jobvanta.test/jobs/job-1"'));
  assert.ok(email.html.includes(unsubscribeUrl));
  assert.ok(!email.html.includes('<script>'));
  assert.ok(email.html.includes('Sam &lt;script&gt;'));
});

test('digest unsubscribe token verifies the user and rejects tampering', () => {
  const userId = '123e4567-e89b-12d3-a456-426614174000';
  const token = createDigestUnsubscribeToken(userId);
  assert.equal(verifyDigestUnsubscribeToken(token), userId);
  assert.equal(verifyDigestUnsubscribeToken(''), null);
  assert.equal(verifyDigestUnsubscribeToken('not-a-token'), null);
  assert.equal(verifyDigestUnsubscribeToken(`${userId}.wrong`), null);
  const otherUser = '123e4567-e89b-12d3-a456-426614174001';
  assert.equal(verifyDigestUnsubscribeToken(`${otherUser}.${token.split('.')[1]}`), null);
});

test('notification settings default the weekly remote digest on and keep it off', () => {
  const defaults = normalizeSettings({});
  assert.equal(defaults.notifications.remoteDigest, true);
  const off = normalizeSettings({ notifications: { remoteDigest: false } });
  assert.equal(off.notifications.remoteDigest, false);
  assert.equal(off.notifications.email, true);
});

test('weekly remote digest email lists real jobs and settings links', () => {
  const email = buildWeeklyRemoteDigest({
    userName: 'Sam',
    appUrl: 'https://jobvanta.test/',
    jobs: [
      {
        id: 'job-1',
        title: 'Support Specialist',
        companyName: 'Acme',
        location: 'Worldwide',
        remoteScope: 'WORLDWIDE',
        sourceName: 'Remote OK',
        discoveredAt: '2026-12-20T00:00:00.000Z',
      },
    ],
  });
  assert.match(email.subject, /1 new remote job/);
  assert.ok(email.text.includes('Support Specialist — Acme'));
  assert.ok(email.text.includes('https://jobvanta.test/jobs/job-1'));
  assert.ok(email.text.includes('https://jobvanta.test/nomad/weekly'));
  assert.ok(email.text.includes('You get this email because you have a remote job alert turned on'));
});

test('weekly digest puts followed companies first and marks test emails', () => {
  const jobs = [
    { id: 'a', title: 'Newest Other', companyName: 'Other Co', location: 'Remote', remoteScope: 'UNKNOWN' as const, sourceName: 'Test', discoveredAt: '2026-12-24T00:00:00.000Z' },
    { id: 'b', title: 'Older Followed', companyName: 'Acme Inc.', location: 'Remote', remoteScope: 'UNKNOWN' as const, sourceName: 'Test', discoveredAt: '2026-12-20T00:00:00.000Z' },
    { id: 'c', title: 'Newer Followed', companyName: 'acme inc', location: 'Remote', remoteScope: 'UNKNOWN' as const, sourceName: 'Test', discoveredAt: '2026-12-22T00:00:00.000Z' },
  ];
  const ordered = orderDigestJobs(jobs, ['acme']);
  assert.deepEqual(ordered.map((job) => job.id), ['c', 'b', 'a']);
  assert.deepEqual(orderDigestJobs(jobs, []).map((job) => job.id), ['a', 'c', 'b']);

  const testEmail = buildWeeklyRemoteDigest({
    userName: 'Sam',
    appUrl: 'https://jobvanta.test',
    jobs: [{ id: 'job-1', title: 'Support Specialist', companyName: 'Acme', location: 'Worldwide', remoteScope: 'WORLDWIDE', sourceName: 'Remote OK', discoveredAt: '2026-12-20T00:00:00.000Z' }],
    test: true,
    fallbackJobs: true,
    unsubscribeUrl: 'https://jobvanta.test/api/nomad/digest/unsubscribe?token=abc',
  });
  assert.match(testEmail.subject, /^\[Test\]/);
  assert.ok(testEmail.text.includes('This is a test email from JOBVANTA.'));
  assert.ok(testEmail.text.includes('current remote job'));
  assert.ok(testEmail.text.includes('You asked for this test email in Settings'));
  assert.ok(testEmail.html.includes('This is a test email from JOBVANTA.'));
  assert.ok(testEmail.html.includes('You asked for this test email'));
});

test('email safety helpers cover one-click unsubscribe and users who turned off all email', () => {
  const headers = listUnsubscribeHeaders('https://jobvanta.test/api/nomad/digest/unsubscribe?token=abc');
  assert.equal(headers['List-Unsubscribe'], '<https://jobvanta.test/api/nomad/digest/unsubscribe?token=abc>');
  assert.equal(headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');

  assert.equal(emailAllowedBySettings({}), true);
  assert.equal(emailAllowedBySettings({ notifications: { email: false } }), false);
  assert.equal(
    emailAllowedBySettings({
      notifications: { newMatches: false, savedSearches: false, jobUpdates: false, deadlines: false, interviews: false, messages: false, industryUpdates: false },
    }),
    false,
    'older accounts with every saved email topic off stay quiet',
  );
  assert.equal(
    emailAllowedBySettings({
      notifications: { newMatches: false, savedSearches: false, jobUpdates: false, deadlines: false, interviews: false, messages: false, industryUpdates: false, remoteDigest: true },
    }),
    true,
    'an explicit weekly digest opt-in still sends',
  );
  assert.equal(emailAllowedBySettings({ notifications: { email: true, industryUpdates: true, newMatches: false, savedSearches: false } }), true);
});

test('email failure messages show the Resend reason and the setting to change', () => {
  const invalidKey = emailFailureMessage({ kind: 'rejected', status: 401, code: 'validation_error', message: 'API key is invalid' });
  assert.ok(invalidKey.includes('Resend rejected the API key (HTTP 401).'));
  assert.ok(invalidKey.includes('API key is invalid'));
  assert.ok(invalidKey.includes('Create a new API key in Resend and save it as RESEND_API_KEY'));

  const testSender = emailFailureMessage({
    kind: 'rejected',
    status: 403,
    code: 'validation_error',
    message:
      'You can only send testing emails to your own email address (owner@example.com). To send emails to other recipients, please verify a domain at resend.com/domains, and change the `from` address to an email using this domain.',
  });
  assert.ok(testSender.includes('You can only send testing emails to your own email address'));
  assert.ok(testSender.includes('o***@example.com'), 'masks the Resend account email');
  assert.ok(!testSender.includes('owner@example.com'));
  assert.ok(testSender.includes('verify a domain at resend.com/domains'));
  assert.ok(testSender.includes('set EMAIL_FROM to an address on that domain'));
  assert.ok(testSender.includes('HTTP 403'));

  const unverified = emailFailureMessage({ kind: 'rejected', status: 403, code: 'validation_error', message: 'The example.com domain is not verified. Please, add and verify your domain.' });
  assert.ok(unverified.includes('The example.com domain is not verified.'));
  assert.ok(unverified.includes('Verify the domain at resend.com/domains'));
  assert.ok(unverified.includes('EMAIL_FROM'));

  const quota = emailFailureMessage({ kind: 'rejected', status: 429, code: 'daily_quota_exceeded', message: 'You have exceeded your daily email sending quota.' });
  assert.ok(quota.includes('You have exceeded your daily email sending quota.'));
  assert.ok(quota.includes('Wait for the quota to reset or upgrade the Resend plan'));

  const rate = emailFailureMessage({ kind: 'rejected', status: 429, code: 'rate_limit_exceeded', message: 'Too many requests. Please limit the number of requests per second.' });
  assert.ok(rate.includes('rate limit (HTTP 429)'));
  assert.ok(rate.includes('Wait a moment and try again.'));

  const badFrom = emailFailureMessage({ kind: 'rejected', status: 422, code: 'validation_error', message: 'Invalid `from` field. The email address needs to follow the format.' });
  assert.ok(badFrom.includes('Invalid `from` field.'));
  assert.ok(badFrom.includes('EMAIL_FROM'));
  assert.ok(badFrom.includes('you@yourdomain.com'));

  const other = emailFailureMessage({ kind: 'rejected', status: 400, code: 'validation_error', message: 'Something odd happened.' });
  assert.ok(other.includes('Resend rejected the test email (HTTP 400).'));
  assert.ok(other.includes('Something odd happened.'));

  const network = emailFailureMessage({ kind: 'unreachable', message: 'fetch failed' });
  assert.ok(network.includes('could not reach Resend (fetch failed)'));
  const timeout = emailFailureMessage({ kind: 'unreachable', message: 'The operation was aborted due to timeout' });
  assert.ok(timeout.includes('timed out'));

  const missing = emailFailureMessage({ kind: 'not_configured' });
  assert.ok(missing.includes('RESEND_API_KEY'));
  assert.ok(missing.includes('EMAIL_FROM'));
});

test('sendEmailResult keeps the Resend status and message when the send fails', async () => {
  const realFetch = globalThis.fetch;
  const oldKey = process.env.RESEND_API_KEY;
  const oldFrom = process.env.EMAIL_FROM;
  process.env.RESEND_API_KEY = 're_test_key';
  process.env.EMAIL_FROM = 'JOBVANTA <onboarding@resend.dev>';
  try {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ statusCode: 403, name: 'validation_error', message: 'You can only send testing emails to your own email address (owner@example.com).' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    const rejected = await sendEmailResult({ to: 'riley@example.com', subject: 'Test digest', text: 'Hello' });
    assert.equal(rejected.ok, false);
    if (!rejected.ok) {
      assert.equal(rejected.failure.kind, 'rejected');
      if (rejected.failure.kind === 'rejected') {
        assert.equal(rejected.failure.status, 403);
        assert.equal(rejected.failure.code, 'validation_error');
        assert.ok(rejected.failure.message.includes('only send testing emails'));
      }
    }

    globalThis.fetch = (async () => {
      throw new Error('connect ECONNREFUSED 127.0.0.1:443');
    }) as typeof fetch;
    const unreachable = await sendEmailResult({ to: 'riley@example.com', subject: 'Test digest', text: 'Hello' });
    assert.equal(unreachable.ok, false);
    if (!unreachable.ok) {
      assert.equal(unreachable.failure.kind, 'unreachable');
      if (unreachable.failure.kind === 'unreachable') assert.ok(unreachable.failure.message.includes('ECONNREFUSED'));
    }
  } finally {
    globalThis.fetch = realFetch;
    if (oldKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = oldKey;
    if (oldFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = oldFrom;
  }
});

test('automatic updater runs when the last successful sync is older than the interval', () => {
  const interval = 20 * 60000;
  const now = Date.parse('2026-12-25T12:00:00.000Z');
  assert.equal(isUpdateDue(null, now, interval), true);
  assert.equal(isUpdateDue(new Date(now - 10 * 60000), now, interval), false);
  assert.equal(isUpdateDue(new Date(now - 25 * 60000), now, interval), true);
  assert.equal(isUpdateDue('not-a-date', now, interval), true);
});

test('updater last-run records are normalized and invalid values are rejected', () => {
  const run = normalizeUpdaterLastRun({
    startedAt: '2026-12-27T10:00:00.000Z',
    finishedAt: '2026-12-27T10:01:00.000Z',
    trigger: 'admin',
    actorEmail: 'admin@jobvanta.local',
    ok: true,
    inserted: 4,
    updated: 20,
    closed: 1,
    skipped: 3,
    sourcesTotal: 6,
    sourcesFailed: 0,
    error: null,
  });
  assert.ok(run);
  assert.equal(run.trigger, 'admin');
  assert.equal(run.actorEmail, 'admin@jobvanta.local');
  assert.equal(run.inserted, 4);
  assert.equal(run.ok, true);
  assert.equal(run.error, null);
  assert.equal(normalizeUpdaterLastRun(null), null);
  assert.equal(normalizeUpdaterLastRun({}), null);
  assert.equal(normalizeUpdaterLastRun({ startedAt: 'x', finishedAt: 'y', trigger: 'other', inserted: -5, error: 12 })?.trigger, 'auto');
  assert.equal(normalizeUpdaterLastRun({ startedAt: 'x', finishedAt: 'y', inserted: -5 })?.inserted, 0);
  assert.equal(normalizeUpdaterLastRun({ startedAt: 'x', finishedAt: 'y', error: 12 })?.error, null);
});
