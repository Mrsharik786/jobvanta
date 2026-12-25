import type { z } from 'zod';
import type { CompanyRow, JobRow } from '@/db/schema';
import { buildFingerprint, annualizeSalary, inferIndustry, isValidHttpUrl } from './jobs/normalize';
import { canonicalizeSkillList, extractSkills } from './jobs/taxonomy';
import type { employerJobSchema } from './schemas';

type EmployerJobInput = z.infer<typeof employerJobSchema>;

export function appBaseUrl(): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

/** Map validated employer job input to database fields shared by create and edit. */
export function employerJobFields(data: EmployerJobInput, company: CompanyRow, jobId: string) {
  const baseUrl = appBaseUrl();
  const description = data.description.trim();
  const location = data.location.trim();
  const title = data.title.trim();
  const inferredRequired = canonicalizeSkillList([...data.skillsRequired, ...extractSkills(title)]);
  const skillsPreferred = canonicalizeSkillList(data.skillsPreferred).filter((s) => !inferredRequired.some((r) => r.toLowerCase() === s.toLowerCase()));
  const industry = data.industry.trim() || inferIndustry(title, description);
  const category = data.category.trim() || industry;
  const jobUrl = `${baseUrl}/jobs/${jobId}`;
  const expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
  const validExpiry = expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt : null;
  const logoUrl = company.logoKey ? `/api/companies/${company.slug}/logo?t=${company.updatedAt.getTime()}` : null;

  return {
    id: jobId,
    source: 'employer',
    sourceId: `employer:${jobId}`,
    sourceName: 'Posted on JOBVANTA',
    sourceUrl: jobUrl,
    applicationUrl: jobUrl,
    title,
    companyName: company.name,
    companyLogo: logoUrl,
    description,
    location,
    isRemote: data.workplaceType === 'REMOTE',
    workplaceType: data.workplaceType,
    employmentType: data.employmentType,
    experienceLevel: data.experienceLevel,
    educationRequirement: data.educationRequirement,
    minYears: data.minYears,
    salaryMin: data.salaryMin ?? null,
    salaryMax: data.salaryMax ?? null,
    salaryCurrency: data.salaryCurrency.toUpperCase(),
    salaryPeriod: data.salaryPeriod,
    salaryRaw: null,
    salaryAnnualUsdMin: annualizeSalary(data.salaryMin, data.salaryPeriod, data.salaryCurrency),
    salaryAnnualUsdMax: annualizeSalary(data.salaryMax ?? data.salaryMin, data.salaryPeriod, data.salaryCurrency),
    skillsRequired: inferredRequired,
    skillsPreferred,
    requirements: data.requirements.map((r) => r.trim()).filter(Boolean).slice(0, 20),
    benefits: data.benefits.map((b) => b.trim()).filter(Boolean).slice(0, 20),
    industry,
    category,
    tags: [...inferredRequired, ...skillsPreferred].slice(0, 25),
    postedAt: new Date(),
    expiresAt: validExpiry,
    lastSeenAt: new Date(),
    lastCheckedAt: new Date(),
    isActive: true,
    status: 'ACTIVE',
    employerId: company.id,
    fingerprint: buildFingerprint(company.name, title, location),
  };
}

export function validateEmployerJobUrls(row: JobRow): boolean {
  return isValidHttpUrl(row.sourceUrl) && isValidHttpUrl(row.applicationUrl);
}

export function employerJobToJson(row: JobRow) {
  return {
    ...row,
    postedAt: row.postedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    discoveredAt: row.discoveredAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    lastCheckedAt: row.lastCheckedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
