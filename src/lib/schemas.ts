import { z } from 'zod';
import { isValidRemoteRegion, isValidRemoteTimeZone } from './remote-prefs';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_SETTINGS,
  EMPTY_PROFILE,
  type EmploymentType,
  type ParsedResume,
  type Role,
  type UserProfile,
  type UserSettings,
} from './types';

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(100),
  email: z.string().trim().toLowerCase().regex(emailRegex, 'Enter a valid email address.').max(254),
  password: z
    .string()
    .min(8, 'Use at least 8 characters.')
    .max(128, 'Password is too long.')
    .regex(/[A-Za-z]/, 'Include at least one letter.')
    .regex(/[0-9]/, 'Include at least one number.'),
  role: z.enum(['USER', 'EMPLOYER']).default('USER'),
  companyName: z.string().trim().max(120).optional().default(''),
  acceptTerms: z.boolean().optional(),
  website: z.string().max(0).optional(), // honeypot
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().regex(emailRegex, 'Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.').max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().regex(emailRegex, 'Enter a valid email address.').max(254),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, 'This reset link is invalid.').max(200),
  password: z
    .string()
    .min(8, 'Use at least 8 characters.')
    .max(128, 'Password is too long.')
    .regex(/[A-Za-z]/, 'Include at least one letter.')
    .regex(/[0-9]/, 'Include at least one number.'),
});

export const emailTokenSchema = z.object({
  token: z.string().trim().min(20, 'This link is invalid.').max(200),
});

const educationEntrySchema = z.object({
  degree: z.string().trim().min(1).max(160),
  field: z.string().trim().max(160).optional(),
  institution: z.string().trim().min(1).max(160),
  location: z.string().trim().max(160).optional(),
  year: z.string().trim().max(40).optional(),
});

const experienceEntrySchema = z.object({
  title: z.string().trim().min(1).max(160),
  company: z.string().trim().min(1).max(160),
  location: z.string().trim().max(160).optional(),
  startDate: z.string().trim().max(40).optional(),
  endDate: z.string().trim().max(40).optional(),
  current: z.boolean().optional(),
  description: z.string().trim().max(2000).optional(),
});

const careerPathSchema = z.object({
  title: z.string().trim().min(1).max(160),
  reason: z.string().trim().max(500).default(''),
  fit: z.number().min(0).max(100).default(0),
});

const employmentTypes = [
  'FULL_TIME',
  'PART_TIME',
  'CONTRACT',
  'FREELANCE',
  'INTERNSHIP',
  'APPRENTICESHIP',
  'TEMPORARY',
  'VOLUNTEER',
  'OTHER',
] as const;

export const parsedResumeSchema = z.object({
  name: z.string().trim().max(120).optional(),
  email: z.string().trim().max(254).optional(),
  phone: z.string().trim().max(60).optional(),
  location: z.string().trim().max(160).optional(),
  linkedin: z.string().trim().max(300).optional(),
  website: z.string().trim().max(300).optional(),
  summary: z.string().trim().max(3000).optional(),
  skills: z.array(z.string().trim().min(1).max(80)).max(80).default([]),
  technicalSkills: z.array(z.string().trim().max(80)).max(80).default([]),
  professionalSkills: z.array(z.string().trim().max(80)).max(80).default([]),
  transferableSkills: z.array(z.string().trim().max(80)).max(80).default([]),
  experience: z.array(experienceEntrySchema).max(30).default([]),
  education: z.array(educationEntrySchema).max(15).default([]),
  certifications: z.array(z.string().trim().min(1).max(160)).max(40).default([]),
  languages: z.array(z.string().trim().min(1).max(80)).max(25).default([]),
  careerPaths: z.array(careerPathSchema).max(10).default([]),
  yearsExperience: z.number().min(0).max(60).default(0),
  highestEducation: z.enum(['NONE', 'HIGH_SCHOOL', 'ASSOCIATE', 'BACHELOR', 'MASTER', 'DOCTORATE', 'UNKNOWN']).default('UNKNOWN'),
  atsScore: z.number().min(0).max(100).default(0),
  atsNotes: z.array(z.string().max(300)).max(20).default([]),
  parseMethod: z.string().max(60).optional(),
});

export const resumeUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  isPrimary: z.boolean().optional(),
  parsedData: parsedResumeSchema.optional(),
});

export const resumeBuildSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(100),
  email: z.string().trim().max(254).optional().default(''),
  phone: z.string().trim().max(60).optional().default(''),
  location: z.string().trim().max(160).optional().default(''),
  summary: z.string().trim().max(2000).optional().default(''),
  desiredTitle: z.string().trim().max(160).optional().default(''),
  skills: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
  experience: z.array(experienceEntrySchema).max(15).default([]),
  education: z.array(educationEntrySchema).max(8).default([]),
  certifications: z.array(z.string().trim().min(1).max(160)).max(20).default([]),
  languages: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
  makePrimary: z.boolean().optional().default(true),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  headline: z.string().trim().max(160).optional(),
  location: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(60).optional(),
  onboarded: z.boolean().optional(),
  profile: z
    .object({
      skills: z.array(z.string().trim().min(1).max(80)).max(80).optional(),
      technicalSkills: z.array(z.string().trim().min(1).max(80)).max(80).optional(),
      professionalSkills: z.array(z.string().trim().min(1).max(80)).max(80).optional(),
      transferableSkills: z.array(z.string().trim().min(1).max(80)).max(80).optional(),
      education: z.array(educationEntrySchema).max(15).optional(),
      experience: z.array(experienceEntrySchema).max(30).optional(),
      certifications: z.array(z.string().trim().min(1).max(160)).max(40).optional(),
      languages: z.array(z.string().trim().min(1).max(80)).max(25).optional(),
      careerPaths: z.array(careerPathSchema).max(10).optional(),
      summary: z.string().trim().max(3000).optional(),
      yearsExperience: z.number().min(0).max(60).optional(),
      highestEducation: z.enum(['NONE', 'HIGH_SCHOOL', 'ASSOCIATE', 'BACHELOR', 'MASTER', 'DOCTORATE', 'UNKNOWN']).optional(),
      desiredTitle: z.string().trim().max(160).optional(),
      desiredSalaryMin: z.number().min(0).max(10000000).nullable().optional(),
      desiredSalaryCurrency: z.string().trim().length(3).optional(),
      desiredSalaryPeriod: z.enum(['YEAR', 'HOUR']).optional(),
      preferredLocations: z.array(z.string().trim().min(1).max(160)).max(10).optional(),
      workPreference: z.enum(['ANY', 'REMOTE', 'HYBRID', 'ONSITE']).optional(),
      remoteOnly: z.boolean().optional(),
      remoteRegion: z.string().trim().max(30).refine((v) => isValidRemoteRegion(v), { message: 'Choose a valid remote region.' }).optional(),
      remoteTimeZone: z.string().trim().max(10).refine((v) => isValidRemoteTimeZone(v), { message: 'Choose a valid time zone.' }).optional(),
      employmentTypes: z.array(z.enum(employmentTypes)).max(9).optional(),
      industries: z.array(z.string().trim().max(100)).max(15).optional(),
      openToWork: z.boolean().optional(),
      searchable: z.boolean().optional(),
      resumeVisibleToEmployers: z.boolean().optional(),
    })
    .optional(),
  settings: z
    .object({
      notifications: z
        .object({
          frequency: z.enum(['INSTANT', 'DAILY', 'WEEKLY']).optional(),
          newMatches: z.boolean().optional(),
          savedSearches: z.boolean().optional(),
          jobUpdates: z.boolean().optional(),
          deadlines: z.boolean().optional(),
          interviews: z.boolean().optional(),
          messages: z.boolean().optional(),
          industryUpdates: z.boolean().optional(),
          remoteDigest: z.boolean().optional(),
          email: z.boolean().optional(),
          push: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),
});

export const jobSaveSchema = z.object({}).optional();

export const jobApplySchema = z.object({
  mode: z.enum(['INTERNAL', 'EXTERNAL']).optional(),
  resumeId: z.string().uuid().nullable().optional(),
  coverLetter: z.string().max(20000).optional().default(''),
});

export const jobReportSchema = z.object({
  reason: z.enum(['FRAUD', 'MISLEADING', 'EXPIRED', 'DISCRIMINATORY', 'REMOTE_LABEL', 'OTHER']),
  details: z.string().trim().max(1500).optional().default(''),
});

export const applicationCreateSchema = z.object({
  jobId: z.string().uuid(),
  status: z.enum(['SAVED', 'PLANNING']).optional().default('SAVED'),
});

export const applicationUpdateSchema = z.object({
  status: z
    .enum(['SAVED', 'PLANNING', 'APPLIED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFER', 'REJECTED', 'HIRED'])
    .optional(),
  notes: z.string().max(8000).optional(),
  interviewAt: z.string().nullable().optional(),
  recruiterName: z.string().trim().max(160).optional(),
  recruiterEmail: z.string().trim().max(254).optional(),
  reminderAt: z.string().nullable().optional(),
  coverLetter: z.string().max(20000).optional(),
  tailoredResume: z.string().max(30000).optional(),
  resumeId: z.string().uuid().nullable().optional(),
});

export const employerJobSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(30, 'Write at least 30 characters so candidates understand the role.').max(20000),
  location: z.string().trim().min(2).max(160),
  workplaceType: z.enum(['REMOTE', 'HYBRID', 'ONSITE']),
  employmentType: z.enum(employmentTypes),
  experienceLevel: z.enum(['ENTRY', 'MID', 'SENIOR', 'LEAD', 'EXECUTIVE', 'INTERNSHIP', 'APPRENTICESHIP', 'UNKNOWN']),
  educationRequirement: z.enum(['NONE', 'HIGH_SCHOOL', 'ASSOCIATE', 'BACHELOR', 'MASTER', 'DOCTORATE', 'UNKNOWN']),
  minYears: z.number().int().min(0).max(40).default(0),
  salaryMin: z.number().int().min(0).max(10000000).nullable().optional(),
  salaryMax: z.number().int().min(0).max(10000000).nullable().optional(),
  salaryCurrency: z.string().trim().length(3).default('USD'),
  salaryPeriod: z.enum(['YEAR', 'HOUR', 'MONTH']).default('YEAR'),
  skillsRequired: z.array(z.string().trim().min(1).max(80)).max(40).default([]),
  skillsPreferred: z.array(z.string().trim().min(1).max(80)).max(40).default([]),
  requirements: z.array(z.string().trim().min(1).max(500)).max(20).default([]),
  benefits: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
  industry: z.string().trim().max(100).default(''),
  category: z.string().trim().max(100).default(''),
  expiresAt: z.string().nullable().optional(),
});

export const companyUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  website: z.string().trim().max(300).optional().default(''),
  industry: z.string().trim().max(100).optional().default(''),
  size: z.string().trim().max(60).optional().default(''),
  description: z.string().trim().max(5000).optional().default(''),
  location: z.string().trim().max(160).optional().default(''),
});

export const verificationRequestSchema = z.object({
  note: z.string().trim().max(1000).optional().default(''),
});

export const contactCandidateSchema = z.object({
  candidateUserId: z.string().uuid(),
  applicationId: z.string().uuid().nullable().optional(),
  subject: z.string().trim().min(2).max(160),
  body: z.string().trim().min(5).max(5000),
});

export const contactEmployerSchema = z.object({
  applicationId: z.string().uuid(),
  subject: z.string().trim().min(2).max(160),
  body: z.string().trim().min(5).max(5000),
});

export const candidateSearchQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  skill: z.string().trim().max(80).optional().default(''),
  location: z.string().trim().max(100).optional().default(''),
  minYears: z.coerce.number().min(0).max(50).optional().default(0),
});

export const assistantMessageSchema = z.object({
  message: z.string().trim().min(1, 'Type a message.').max(1500),
  jobId: z.string().uuid().nullable().optional(),
});

export const employerApplicationUpdateSchema = z.object({
  status: z.enum(['APPLIED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFER', 'REJECTED', 'HIRED']).optional(),
  notes: z.string().max(8000).optional(),
});

export const coverLetterSchema = z.object({ jobId: z.string().uuid() });
export const tailorResumeSchema = z.object({ jobId: z.string().uuid() });
export const interviewSchema = z.object({ jobId: z.string().uuid() });
export const recruiterMessageSchema = z.object({ jobId: z.string().uuid() });

export const reportResolveSchema = z.object({
  status: z.enum(['RESOLVED', 'DISMISSED']),
  adminNote: z.string().trim().max(1000).optional().default(''),
  removeJob: z.boolean().optional().default(false),
});

export const adminUserUpdateSchema = z.object({
  role: z.enum(['USER', 'EMPLOYER', 'ADMIN']).optional(),
  plan: z.enum(['FREE', 'PRO']).optional(),
  suspended: z.boolean().optional(),
});

export const adminJobUpdateSchema = z.object({
  status: z.enum(['ACTIVE', 'PENDING', 'REMOVED', 'CLOSED']).optional(),
});

export const adminEmployerUpdateSchema = z.object({
  verificationStatus: z.enum(['UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED']).optional(),
  verificationNote: z.string().trim().max(1000).optional(),
});

export const adminSettingsSchema = z.object({
  key: z.string().trim().min(2).max(80),
  value: z.record(z.string(), z.unknown()),
});

export const pushSubscribeSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(300), auth: z.string().min(5).max(100) }),
});

export const discoveryRunSchema = z.object({
  source: z.string().trim().max(60).optional().default('all'),
});

export function normalizeProfile(raw: unknown): UserProfile {
  const base = EMPTY_PROFILE;
  if (!raw || typeof raw !== 'object') return { ...base };
  const r = raw as Partial<UserProfile>;
  const arr = <T,>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);
  return {
    location: typeof r.location === 'string' ? r.location : '',
    skills: arr(r.skills),
    technicalSkills: arr(r.technicalSkills),
    professionalSkills: arr(r.professionalSkills),
    transferableSkills: arr(r.transferableSkills),
    education: arr(r.education),
    experience: arr(r.experience),
    certifications: arr(r.certifications),
    languages: arr(r.languages),
    careerPaths: arr(r.careerPaths),
    summary: typeof r.summary === 'string' ? r.summary : '',
    yearsExperience: typeof r.yearsExperience === 'number' && Number.isFinite(r.yearsExperience) ? r.yearsExperience : 0,
    highestEducation: r.highestEducation ?? 'UNKNOWN',
    desiredTitle: typeof r.desiredTitle === 'string' ? r.desiredTitle : '',
    desiredSalaryMin: typeof r.desiredSalaryMin === 'number' ? r.desiredSalaryMin : null,
    desiredSalaryCurrency: typeof r.desiredSalaryCurrency === 'string' ? r.desiredSalaryCurrency : 'USD',
    desiredSalaryPeriod: r.desiredSalaryPeriod === 'HOUR' ? 'HOUR' : 'YEAR',
    preferredLocations: arr(r.preferredLocations),
    workPreference: r.workPreference ?? 'ANY',
    remoteOnly: r.remoteOnly === true,
    remoteRegion: typeof r.remoteRegion === 'string' && isValidRemoteRegion(r.remoteRegion) ? r.remoteRegion : '',
    remoteTimeZone: typeof r.remoteTimeZone === 'string' && isValidRemoteTimeZone(r.remoteTimeZone) ? r.remoteTimeZone : '',
    employmentTypes: arr(r.employmentTypes) as EmploymentType[],
    industries: arr(r.industries),
    openToWork: r.openToWork !== false,
    searchable: r.searchable === true,
    resumeVisibleToEmployers: r.resumeVisibleToEmployers === true,
  };
}

export function normalizeSettings(raw: unknown): UserSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<UserSettings>;
  return {
    ...DEFAULT_SETTINGS,
    ...r,
    notifications: {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      ...(r.notifications && typeof r.notifications === 'object' ? r.notifications : {}),
    },
  };
}

const EMAIL_TOPIC_KEYS = ['newMatches', 'savedSearches', 'jobUpdates', 'deadlines', 'interviews', 'messages', 'industryUpdates'] as const;

/**
 * True only when the user still accepts email. This is false when the email
 * channel is off, or when the user turned off every email topic.
 */
export function emailAllowedBySettings(raw: unknown): boolean {
  const n = normalizeSettings(raw).notifications;
  if (!n.email) return false;
  const rawN = raw && typeof raw === 'object' ? (raw as { notifications?: Record<string, unknown> }).notifications : undefined;
  const anyTopicOn = EMAIL_TOPIC_KEYS.some((key) => n[key] !== false);
  // remoteDigest was added after the other topics. Count it only when it is
  // saved as on, so older accounts that turned off every email topic stay off.
  return anyTopicOn || rawN?.remoteDigest === true;
}

export function buildProfileFromResume(parsed: ParsedResume, previous?: UserProfile): UserProfile {
  const prev = previous ?? { ...EMPTY_PROFILE };
  const langCert = parsed.certifications ?? [];
  return {
    ...prev,
    skills: parsed.skills,
    technicalSkills: parsed.technicalSkills,
    professionalSkills: parsed.professionalSkills,
    transferableSkills: parsed.transferableSkills,
    education: parsed.education,
    experience: parsed.experience,
    certifications: langCert,
    languages: parsed.languages,
    careerPaths: parsed.careerPaths,
    summary: parsed.summary || prev.summary,
    yearsExperience: parsed.yearsExperience,
    highestEducation: parsed.highestEducation,
    desiredTitle: prev.desiredTitle || parsed.careerPaths[0]?.title || '',
  };
}

export function roleIsAtLeast(role: Role, allowed: Role[]): boolean {
  return allowed.includes(role);
}

export type { ParsedResume };
