import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COUNTRY_OPTIONS,
  buildWhere,
  countryLabel,
  parseJobQuery,
  paramsToQueryString,
  type JobSearchParams,
} from '../src/lib/jobs/search';

test('parseJobQuery reads every supported filter and clamps values', () => {
  const sp = new URLSearchParams(
    'q=software+engineer&location=Austin&workplace=REMOTE&type=FULL_TIME,INTERNSHIP&level=ENTRY,SENIOR&education=BACHELOR&industry=Technology&source=greenhouse&country=US&currency=eur&minSalary=80000&posted=7&sort=match&page=2&limit=24&category=remote',
  );
  const params = parseJobQuery(sp);
  assert.equal(params.q, 'software engineer');
  assert.equal(params.location, 'Austin');
  assert.equal(params.workplace, 'REMOTE');
  assert.deepEqual(params.employmentTypes, ['FULL_TIME', 'INTERNSHIP']);
  assert.deepEqual(params.experienceLevels, ['ENTRY', 'SENIOR']);
  assert.deepEqual(params.education, ['BACHELOR']);
  assert.deepEqual(params.industries, ['Technology']);
  assert.equal(params.source, 'greenhouse');
  assert.equal(params.country, 'us');
  assert.equal(params.currency, 'EUR');
  assert.equal(params.minSalaryAnnual, 80000);
  assert.equal(params.postedDays, 7);
  assert.equal(params.sort, 'match');
  assert.equal(params.page, 2);
  assert.equal(params.limit, 24);
  assert.equal(params.category, 'remote');
});

test('parseJobQuery rejects invalid enums and clamps out-of-range paging', () => {
  const params = parseJobQuery(
    new URLSearchParams('workplace=MOON&sort=weird&category=nope&type=NOT_REAL,FULL_TIME&level=WIZARD&page=-3&limit=1000'),
  );
  assert.equal(params.workplace, '');
  assert.equal(params.sort, 'recent');
  assert.equal(params.category, '');
  assert.deepEqual(params.employmentTypes, ['FULL_TIME']);
  assert.deepEqual(params.experienceLevels, []);
  assert.equal(params.page, 1);
  assert.equal(params.limit, 48);
  assert.equal(parseJobQuery(new URLSearchParams('')).limit, 12);
});

test('parseJobQuery converts hourly minimum pay to yearly', () => {
  assert.equal(parseJobQuery(new URLSearchParams('minHourly=25')).minSalaryAnnual, 25 * 2080);
  assert.equal(parseJobQuery(new URLSearchParams('minSalary=30&salaryPeriod=HOUR')).minSalaryAnnual, 30 * 2080);
  assert.equal(parseJobQuery(new URLSearchParams('minSalary=90000&salaryPeriod=YEAR')).minSalaryAnnual, 90000);
});

test('paramsToQueryString round-trips through parseJobQuery', () => {
  const original: JobSearchParams = {
    q: 'data analyst',
    location: 'Austin, TX',
    workplace: 'HYBRID',
    employmentTypes: ['FULL_TIME'],
    experienceLevels: ['MID'],
    education: ['BACHELOR'],
    industries: ['Technology'],
    source: 'lever',
    country: 'us',
    currency: 'USD',
    minSalaryAnnual: 75000,
    postedDays: 14,
    sort: 'salary',
    page: 2,
    limit: 12,
    category: 'skills',
  };
  const qs = paramsToQueryString(original);
  const parsed = parseJobQuery(new URLSearchParams(qs));
  assert.equal(parsed.q, original.q);
  assert.equal(parsed.location, original.location);
  assert.equal(parsed.workplace, original.workplace);
  assert.deepEqual(parsed.employmentTypes, original.employmentTypes);
  assert.deepEqual(parsed.experienceLevels, original.experienceLevels);
  assert.deepEqual(parsed.education, original.education);
  assert.deepEqual(parsed.industries, original.industries);
  assert.equal(parsed.source, original.source);
  assert.equal(parsed.country, original.country);
  assert.equal(parsed.currency, original.currency);
  assert.equal(parsed.minSalaryAnnual, original.minSalaryAnnual);
  assert.equal(parsed.postedDays, original.postedDays);
  assert.equal(parsed.sort, original.sort);
  assert.equal(parsed.page, original.page);
  assert.equal(parsed.limit, original.limit);
  assert.equal(parsed.category, original.category);

  assert.equal(paramsToQueryString({}), '');
});

test('country filters have unique codes, valid patterns, and labels', () => {
  assert.ok(COUNTRY_OPTIONS.length >= 10);
  const values = COUNTRY_OPTIONS.map((c) => c.value);
  assert.equal(new Set(values).size, values.length, 'country codes must be unique');
  for (const c of COUNTRY_OPTIONS) {
    assert.equal(c.value, c.value.toLowerCase());
    assert.ok(c.label.length > 0);
    assert.doesNotThrow(() => new RegExp(c.pattern, 'i'), `invalid pattern for ${c.value}`);
  }
  assert.equal(countryLabel('us'), 'United States');
  assert.equal(countryLabel('zz'), 'zz');

  const pattern = (value: string) => new RegExp(COUNTRY_OPTIONS.find((c) => c.value === value)!.pattern, 'i');
  assert.ok(pattern('us').test('Austin, TX'));
  assert.ok(pattern('us').test('New York, United States'));
  assert.ok(pattern('ca').test('Toronto, ON'));
  assert.ok(pattern('ca').test('Vancouver, Canada'));
  assert.ok(pattern('uk').test('London, United Kingdom'));
  assert.ok(pattern('de').test('Berlin, Germany'));
  assert.ok(!pattern('us').test('London, United Kingdom'));
  assert.ok(!pattern('us').test('Toronto, ON'));
});

test('buildWhere builds a filter for country, currency, and keyword without a database', () => {
  const where = buildWhere({ q: 'software engineer', country: 'us', currency: 'usd' }, null);
  assert.ok(where, 'expected a SQL condition');
  const unknownCountry = buildWhere({ country: 'not-a-country' }, null);
  assert.ok(unknownCountry, 'unknown countries are ignored instead of throwing');
});
