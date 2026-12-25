import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NOMAD_CATEGORY_IDS,
  NOMAD_HIGH_PAY_MIN,
  NOMAD_MAX_LIMIT,
  applyNomadCategory,
  buildNomadSearchParams,
  isNomadCategory,
  nomadCategoryDefaults,
  nomadQueryString,
} from '../src/lib/nomad-shared';
import { nomadFiltersFromQuery } from '../src/lib/nomad';

test('Nomad search params are always remote-only and sanitize filters', () => {
  const params = buildNomadSearchParams({ ...applyNomadCategory('all'), q: 'support', limit: 500 });
  assert.equal(params.workplace, 'REMOTE');
  assert.equal(params.category, '');
  assert.equal(params.limit, NOMAD_MAX_LIMIT);
  assert.equal(params.page, 1);
  assert.equal(params.q, 'support');
  assert.equal(params.sort, 'recent');
  assert.equal(params.country, '');
  assert.equal(params.currency, '');

  const cleaned = buildNomadSearchParams({
    ...applyNomadCategory('all'),
    employmentTypes: ['full_time', 'NOT_REAL'],
    experienceLevels: ['ENTRY', 'WIZARD'],
    education: ['NONE', 'PHD'],
    minSalaryAnnual: -5,
    postedDays: -2,
    page: -3,
  });
  assert.deepEqual(cleaned.employmentTypes, ['FULL_TIME']);
  assert.deepEqual(cleaned.experienceLevels, ['ENTRY']);
  assert.deepEqual(cleaned.education, ['NONE']);
  assert.equal(cleaned.minSalaryAnnual, null);
  assert.equal(cleaned.postedDays, null);
  assert.equal(cleaned.page, 1);
  assert.equal(cleaned.workplace, 'REMOTE');
});

test('Nomad categories map to real remote-work filter presets', () => {
  assert.equal(NOMAD_HIGH_PAY_MIN, 70000);
  assert.equal(nomadCategoryDefaults('high-paying').minSalaryAnnual, 70000);
  assert.equal(nomadCategoryDefaults('high-paying').sort, 'salary');
  assert.equal(nomadCategoryDefaults('best').sort, 'match');
  assert.deepEqual(nomadCategoryDefaults('entry').experienceLevels, ['ENTRY', 'INTERNSHIP', 'APPRENTICESHIP']);
  assert.deepEqual(nomadCategoryDefaults('flexible').employmentTypes, ['PART_TIME', 'CONTRACT', 'FREELANCE', 'TEMPORARY', 'VOLUNTEER']);
  assert.deepEqual(nomadCategoryDefaults('no-degree').education, ['NONE', 'HIGH_SCHOOL']);

  const switched = applyNomadCategory('flexible', { q: 'writer', location: 'Europe', postedDays: 7 });
  assert.equal(switched.category, 'flexible');
  assert.equal(switched.q, 'writer');
  assert.equal(switched.location, 'Europe');
  assert.equal(switched.postedDays, 7);
  assert.equal(switched.page, 1);
  assert.deepEqual(switched.employmentTypes, ['PART_TIME', 'CONTRACT', 'FREELANCE', 'TEMPORARY', 'VOLUNTEER']);
});

test('Nomad query parsing keeps presets, honors overrides, and ignores non-remote workplace', () => {
  const entry = nomadFiltersFromQuery(new URLSearchParams('category=entry&workplace=ONSITE&q=developer'));
  assert.equal(entry.category, 'entry');
  assert.deepEqual(entry.experienceLevels, ['ENTRY', 'INTERNSHIP', 'APPRENTICESHIP']);
  const entryParams = buildNomadSearchParams(entry);
  assert.equal(entryParams.workplace, 'REMOTE');
  assert.equal(entryParams.q, 'developer');

  const flexible = nomadFiltersFromQuery(new URLSearchParams('category=flexible&type=CONTRACT'));
  assert.deepEqual(flexible.employmentTypes, ['CONTRACT']);
  assert.equal(buildNomadSearchParams(flexible).workplace, 'REMOTE');

  const bad = nomadFiltersFromQuery(new URLSearchParams('category=not-real&workplace=HYBRID'));
  assert.equal(bad.category, 'all');
  assert.equal(buildNomadSearchParams(bad).workplace, 'REMOTE');

  const pay = nomadFiltersFromQuery(new URLSearchParams('category=high-paying&minSalary=90000'));
  assert.equal(pay.minSalaryAnnual, 90000);
  assert.equal(nomadFiltersFromQuery(new URLSearchParams('category=high-paying')).minSalaryAnnual, 70000);

  assert.equal(nomadFiltersFromQuery(new URLSearchParams('category=best')).sort, 'match');
  assert.equal(nomadFiltersFromQuery(new URLSearchParams('workplace=ONSITE')).category, 'all');

  for (const id of NOMAD_CATEGORY_IDS) assert.equal(isNomadCategory(id), true);
  assert.equal(isNomadCategory('remote'), false);
});

test('Nomad filters round-trip through the query string', () => {
  const filters = { ...applyNomadCategory('no-degree'), q: 'designer', location: 'Worldwide', postedDays: 14, sort: 'salary' as const, page: 2 };
  const qs = nomadQueryString(filters);
  const back = nomadFiltersFromQuery(new URLSearchParams(qs));
  assert.equal(back.category, 'no-degree');
  assert.equal(back.q, 'designer');
  assert.equal(back.location, 'Worldwide');
  assert.equal(back.postedDays, 14);
  assert.equal(back.sort, 'salary');
  assert.equal(back.page, 2);
  assert.deepEqual(back.education, ['NONE', 'HIGH_SCHOOL']);
  assert.equal(buildNomadSearchParams(back).workplace, 'REMOTE');
});
