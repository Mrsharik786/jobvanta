import type { JobRow } from '@/db/schema';
import type {
  EducationLevel,
  EmploymentType,
  ExperienceLevel,
  JobRecord,
  RemoteScope,
  WorkplaceType,
} from '../types';

export function jobRowToRecord(row: JobRow): JobRecord {
  return {
    id: row.id,
    source: row.source,
    sourceId: row.sourceId,
    sourceName: row.sourceName,
    sourceUrl: row.sourceUrl,
    applicationUrl: row.applicationUrl,
    title: row.title,
    companyName: row.companyName,
    companyLogo: row.companyLogo,
    description: row.description,
    location: row.location,
    isRemote: row.isRemote,
    workplaceType: row.workplaceType as WorkplaceType,
    remoteScope: (row.remoteScope as RemoteScope) || 'UNKNOWN',
    employmentType: row.employmentType as EmploymentType,
    experienceLevel: row.experienceLevel as ExperienceLevel,
    educationRequirement: row.educationRequirement as EducationLevel,
    minYears: row.minYears,
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    salaryCurrency: row.salaryCurrency,
    salaryPeriod: row.salaryPeriod,
    salaryRaw: row.salaryRaw,
    salaryAnnualUsdMin: row.salaryAnnualUsdMin,
    salaryAnnualUsdMax: row.salaryAnnualUsdMax,
    skillsRequired: row.skillsRequired ?? [],
    skillsPreferred: row.skillsPreferred ?? [],
    requirements: row.requirements ?? [],
    benefits: row.benefits ?? [],
    industry: row.industry,
    category: row.category,
    tags: row.tags ?? [],
    postedAt: row.postedAt ? row.postedAt.toISOString() : null,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    discoveredAt: row.discoveredAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    lastCheckedAt: row.lastCheckedAt.toISOString(),
    isActive: row.isActive,
    status: row.status,
    employerId: row.employerId,
    fingerprint: row.fingerprint,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function jobRowsToRecords(rows: JobRow[]): JobRecord[] {
  return rows.map(jobRowToRecord);
}
