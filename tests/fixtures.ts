import { EMPTY_PROFILE, type JobRecord, type UserProfile } from '../src/lib/types';

/** Fixed timestamps keep tests deterministic. */
export const FIXED_DATE = '2026-01-10T12:00:00.000Z';

export function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    ...EMPTY_PROFILE,
    location: 'Austin, TX',
    skills: ['Customer Service', 'CRM', 'Zendesk', 'Microsoft Excel'],
    desiredTitle: 'Customer Support Specialist',
    desiredSalaryMin: 60000,
    desiredSalaryCurrency: 'USD',
    desiredSalaryPeriod: 'YEAR',
    employmentTypes: ['FULL_TIME'],
    workPreference: 'ANY',
    yearsExperience: 4,
    highestEducation: 'ASSOCIATE',
    experience: [
      {
        title: 'Customer Support Specialist',
        company: 'BrightWave Solutions',
        location: 'Austin, TX',
        startDate: 'Jan 2022',
        current: true,
        description: 'Resolved customer tickets using Zendesk and Salesforce while keeping a 96% satisfaction score.',
      },
    ],
    ...overrides,
  };
}

export function makeJob(overrides: Partial<JobRecord> = {}): JobRecord {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    source: 'test',
    sourceId: 'test:1',
    sourceName: 'Test source',
    sourceUrl: 'https://example.com/jobs/1',
    applicationUrl: 'https://example.com/jobs/1/apply',
    title: 'Customer Support Specialist',
    companyName: 'Acme Inc',
    companyLogo: null,
    description:
      'Acme Inc is hiring a Customer Support Specialist to help customers by phone and email. You will use Zendesk and CRM tools daily.',
    location: 'Austin, TX',
    isRemote: false,
    workplaceType: 'ONSITE',
    remoteScope: 'UNKNOWN',
    employmentType: 'FULL_TIME',
    experienceLevel: 'MID',
    educationRequirement: 'HIGH_SCHOOL',
    minYears: 2,
    salaryMin: 50000,
    salaryMax: 70000,
    salaryCurrency: 'USD',
    salaryPeriod: 'YEAR',
    salaryRaw: '$50,000 - $70,000 per year',
    salaryAnnualUsdMin: 50000,
    salaryAnnualUsdMax: 70000,
    skillsRequired: ['Customer Service', 'CRM', 'Zendesk'],
    skillsPreferred: ['Salesforce'],
    requirements: ['2+ years of customer support experience'],
    benefits: ['Health insurance'],
    industry: 'Customer Support',
    category: 'Customer Support',
    tags: ['support'],
    postedAt: '2026-01-01T00:00:00.000Z',
    expiresAt: null,
    discoveredAt: FIXED_DATE,
    lastSeenAt: FIXED_DATE,
    lastCheckedAt: FIXED_DATE,
    isActive: true,
    status: 'ACTIVE',
    employerId: null,
    fingerprint: 'acme|customer-support-specialist|austin',
    createdAt: FIXED_DATE,
    updatedAt: FIXED_DATE,
    ...overrides,
  };
}

export const RESUME_TEXT = `ALEX MORGAN
Austin, TX | alex.morgan@example.com | (512) 555-0142 | linkedin.com/in/alexmorgan

PROFESSIONAL SUMMARY
Customer support professional with 4 years of experience helping customers resolve billing, account, and product issues.

SKILLS
Customer Service, CRM, Zendesk, Salesforce, Microsoft Excel, Communication, Troubleshooting, Data Entry, Scheduling, Administrative Support, Active Listening

EXPERIENCE
Customer Support Specialist | BrightWave Solutions | Austin, TX | Jan 2022 - Present
- Resolved 40+ customer tickets per day while maintaining a 96% satisfaction score.
- Improved first-response time by 25% by creating a shared reply library.
Administrative Assistant | Lakeside Realty | Austin, TX | Jun 2020 - Dec 2021
- Scheduled 20+ appointments weekly and maintained accurate client records.
- Prepared reports in Microsoft Excel and supported front desk operations.

EDUCATION
Associate of Science in Business Administration
Austin Community College, 2020

CERTIFICATIONS
Customer Service Excellence Certificate

LANGUAGES
English (Native), Spanish (Professional)`;
