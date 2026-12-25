import test from 'node:test';
import assert from 'node:assert/strict';
import {
  annualizeSalary,
  buildFingerprint,
  extractRequirements,
  extractSalaryFromText,
  inferEducationRequirement,
  inferEmploymentType,
  inferExperienceLevel,
  inferMinYears,
  inferWorkplace,
  isValidHttpUrl,
  normalizeJob,
} from '../src/lib/jobs/normalize';

test('annualizeSalary converts hourly and foreign-currency pay to yearly USD', () => {
  assert.equal(annualizeSalary(30, 'HOUR', 'USD'), 30 * 2080);
  assert.equal(annualizeSalary(60000, 'YEAR', 'USD'), 60000);
  assert.equal(annualizeSalary(60000, 'YEAR', 'EUR'), Math.round(60000 * 1.08));
  assert.equal(annualizeSalary(5000, 'MONTH', 'USD'), 60000);
  assert.equal(annualizeSalary(0, 'YEAR', 'USD'), null);
  assert.equal(annualizeSalary(null, 'YEAR', 'USD'), null);
  assert.equal(annualizeSalary(-10, 'HOUR', 'USD'), null);
});

test('buildFingerprint ignores company suffixes and seniority words', () => {
  const a = buildFingerprint('Acme, Inc.', 'Senior Software Engineer', 'Austin, TX');
  const b = buildFingerprint('ACME LLC', 'Software Engineer', 'Austin, TX');
  assert.equal(a, 'acme|software-engineer|austin');
  assert.equal(a, b);
  const otherCity = buildFingerprint('Acme, Inc.', 'Software Engineer', 'Denver, CO');
  assert.notEqual(a, otherCity);
});

test('employment type, workplace, experience, and education inference', () => {
  assert.equal(inferEmploymentType('This is a part-time role'), 'PART_TIME');
  assert.equal(inferEmploymentType('Full-time permanent position'), 'FULL_TIME');
  assert.equal(inferEmploymentType('Summer internship program'), 'INTERNSHIP');
  assert.equal(inferEmploymentType('Short-term contract role'), 'CONTRACT');
  assert.equal(inferEmploymentType(''), 'OTHER');

  assert.deepEqual(inferWorkplace('Fully remote position', {}), { isRemote: true, workplaceType: 'REMOTE' });
  assert.deepEqual(inferWorkplace('Great job', { workplaceHint: 'hybrid' }), { isRemote: false, workplaceType: 'HYBRID' });
  assert.deepEqual(inferWorkplace('Work on-site in our office', {}), { isRemote: false, workplaceType: 'ONSITE' });

  assert.equal(inferExperienceLevel('Senior Software Engineer', '', 5), 'SENIOR');
  assert.equal(inferExperienceLevel('Junior Developer', '', 0), 'ENTRY');
  assert.equal(inferExperienceLevel('Data Analyst', '', 0), 'UNKNOWN');
  assert.equal(inferExperienceLevel('Software Engineer', '', 7), 'SENIOR');
  assert.equal(inferExperienceLevel('Software Engineer', '', 3), 'MID');

  assert.equal(inferEducationRequirement('A bachelor degree is required.'), 'BACHELOR');
  assert.equal(inferEducationRequirement('Master of Science preferred.'), 'MASTER');
  assert.equal(inferEducationRequirement('No degree required for this role.'), 'HIGH_SCHOOL');
  assert.equal(inferEducationRequirement('No degree needed in this role.'), 'NONE');
  assert.equal(inferEducationRequirement('We look for great teammates.'), 'UNKNOWN');
});

test('inferMinYears reads common experience phrasing', () => {
  assert.equal(inferMinYears('Requirements: 3+ years of experience with SQL.'), 3);
  assert.equal(inferMinYears('Must have at least 5 years of professional experience.'), 5);
  assert.equal(inferMinYears('No experience needed; we provide training.'), 0);
});

test('extractSalaryFromText reads ranges and single figures only with pay context', () => {
  const range = extractSalaryFromText('The salary range is $90,000 - $120,000 per year.');
  assert.ok(range);
  assert.equal(range.salaryMin, 90000);
  assert.equal(range.salaryMax, 120000);
  assert.equal(range.salaryCurrency, 'USD');
  assert.equal(range.salaryPeriod, 'YEAR');

  const euro = extractSalaryFromText('Compensation: €55,000 - €65,000 annually');
  assert.ok(euro);
  assert.equal(euro.salaryMin, 55000);
  assert.equal(euro.salaryMax, 65000);
  assert.equal(euro.salaryCurrency, 'EUR');
  assert.equal(euro.salaryPeriod, 'YEAR');

  const single = extractSalaryFromText('The salary is $120,000 per year.');
  assert.ok(single);
  assert.equal(single.salaryMin, 120000);
  assert.equal(single.salaryMax, null);
  assert.equal(single.salaryPeriod, 'YEAR');

  assert.equal(extractSalaryFromText('We have 25 customers and 1000 users on the platform.'), null);
  assert.equal(extractSalaryFromText(''), null);
});

test('extractSalaryFromText parses plain hourly rates such as $28.50 per hour', () => {
  const hourly = extractSalaryFromText('Pay rate: $28.50 per hour');
  assert.ok(hourly);
  assert.equal(hourly.salaryMin, 28.5);
  assert.equal(hourly.salaryMax, null);
  assert.equal(hourly.salaryCurrency, 'USD');
  assert.equal(hourly.salaryPeriod, 'HOUR');

  const hourlyRange = extractSalaryFromText('Hourly pay: $22 - $30 per hour');
  assert.ok(hourlyRange);
  assert.equal(hourlyRange.salaryMin, 22);
  assert.equal(hourlyRange.salaryMax, 30);
  assert.equal(hourlyRange.salaryPeriod, 'HOUR');
});

test('extractRequirements separates requirement lines from benefit lines', () => {
  const text = [
    'Requirements:',
    '- 3+ years of experience with Python and SQL required',
    '- Must have strong knowledge of data pipelines',
    'Benefits:',
    '- Health insurance and dental coverage for you and your family',
    '- Paid time off and 401(k) retirement plan',
  ].join('\n');
  const result = extractRequirements(text);
  assert.equal(result.requirements.length, 2);
  assert.ok(result.requirements[0]!.includes('Python'));
  assert.equal(result.benefits.length, 2);
  assert.ok(result.benefits.some((b) => /401\(k\)/i.test(b)));
});

test('normalizeJob produces a complete normalized listing', () => {
  const job = normalizeJob({
    source: 'test',
    sourceName: 'Test',
    sourceId: '1',
    sourceUrl: 'https://x.test/job/1',
    applicationUrl: 'https://x.test/apply',
    title: 'Junior Data Analyst',
    companyName: 'Acme Inc',
    description:
      'We are hiring a Junior Data Analyst. Requirements: 2 years of experience with SQL and Excel. Bachelor degree required. This is a remote position. Salary: $60,000 - $75,000 per year.',
    location: 'Remote',
    tags: ['Data'],
  });
  assert.equal(job.title, 'Junior Data Analyst');
  assert.equal(job.companyName, 'Acme Inc');
  assert.equal(job.isRemote, true);
  assert.equal(job.workplaceType, 'REMOTE');
  assert.equal(job.experienceLevel, 'ENTRY');
  assert.equal(job.educationRequirement, 'BACHELOR');
  assert.equal(job.minYears, 2);
  assert.equal(job.salaryMin, 60000);
  assert.equal(job.salaryMax, 75000);
  assert.equal(job.salaryCurrency, 'USD');
  assert.equal(job.salaryPeriod, 'YEAR');
  assert.equal(job.salaryAnnualUsdMin, 60000);
  assert.equal(job.salaryAnnualUsdMax, 75000);
  assert.ok(job.skillsRequired.some((s) => /sql/i.test(s)));
  assert.ok(job.skillsRequired.some((s) => /excel/i.test(s)));
  assert.equal(job.fingerprint, 'acme|data-analyst|remote');
  assert.equal(job.industry, 'Technology');
  assert.ok(job.description.length > 40);
});

test('normalizeJob leaves pay empty when the listing states no salary', () => {
  const job = normalizeJob({
    source: 'test',
    sourceName: 'Test',
    sourceId: '2',
    sourceUrl: 'https://x.test/job/2',
    applicationUrl: 'https://x.test/job/2',
    title: 'Warehouse Associate',
    companyName: 'Boxes Co',
    description: 'Move stock, load trucks, and keep the warehouse clean and organized.',
    location: 'Columbus, OH',
  });
  assert.equal(job.salaryMin, null);
  assert.equal(job.salaryMax, null);
  assert.equal(job.salaryAnnualUsdMin, null);
  assert.equal(job.salaryAnnualUsdMax, null);
  assert.equal(job.fingerprint, 'boxes|warehouse-associate|columbus');
});

test('isValidHttpUrl accepts only http and https URLs', () => {
  assert.equal(isValidHttpUrl('https://example.com/job'), true);
  assert.equal(isValidHttpUrl('http://example.com/job'), true);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpUrl('not a url'), false);
  assert.equal(isValidHttpUrl(''), false);
});
