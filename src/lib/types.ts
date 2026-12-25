export type Role = 'USER' | 'EMPLOYER' | 'ADMIN';

export type EmploymentType =
  | 'FULL_TIME'
  | 'PART_TIME'
  | 'CONTRACT'
  | 'FREELANCE'
  | 'INTERNSHIP'
  | 'APPRENTICESHIP'
  | 'TEMPORARY'
  | 'VOLUNTEER'
  | 'OTHER';

export type ExperienceLevel =
  | 'ENTRY'
  | 'MID'
  | 'SENIOR'
  | 'LEAD'
  | 'EXECUTIVE'
  | 'INTERNSHIP'
  | 'APPRENTICESHIP'
  | 'UNKNOWN';

export type WorkplaceType = 'REMOTE' | 'HYBRID' | 'ONSITE' | 'UNKNOWN';

/** Remote eligibility read from the listing text. UNKNOWN means the listing does not say. */
export type RemoteScope = 'WORLDWIDE' | 'REGION' | 'COUNTRY' | 'UNKNOWN';

export type EducationLevel =
  | 'NONE'
  | 'HIGH_SCHOOL'
  | 'ASSOCIATE'
  | 'BACHELOR'
  | 'MASTER'
  | 'DOCTORATE'
  | 'UNKNOWN';

export type ApplicationStatus =
  | 'SAVED'
  | 'PLANNING'
  | 'APPLIED'
  | 'INTERVIEW_SCHEDULED'
  | 'INTERVIEW_COMPLETED'
  | 'OFFER'
  | 'REJECTED'
  | 'HIRED';

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'SAVED',
  'PLANNING',
  'APPLIED',
  'INTERVIEW_SCHEDULED',
  'INTERVIEW_COMPLETED',
  'OFFER',
  'REJECTED',
  'HIRED',
];

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  SAVED: 'Saved',
  PLANNING: 'Planning to Apply',
  APPLIED: 'Applied',
  INTERVIEW_SCHEDULED: 'Interview Scheduled',
  INTERVIEW_COMPLETED: 'Interview Completed',
  OFFER: 'Offer Received',
  REJECTED: 'Rejected',
  HIRED: 'Hired',
};

export interface EducationEntry {
  degree: string;
  field?: string;
  institution: string;
  location?: string;
  year?: string;
}

export interface ExperienceEntry {
  title: string;
  company: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  current?: boolean;
  description?: string;
}

export interface CareerPath {
  title: string;
  reason: string;
  fit: number;
}

export interface ParsedResume {
  name?: string;
  email?: string;
  phone?: string;
  location?: string;
  linkedin?: string;
  website?: string;
  summary?: string;
  skills: string[];
  technicalSkills: string[];
  professionalSkills: string[];
  transferableSkills: string[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
  certifications: string[];
  languages: string[];
  careerPaths: CareerPath[];
  yearsExperience: number;
  highestEducation: EducationLevel;
  atsScore: number;
  atsNotes: string[];
  parseMethod?: string;
}

export interface NotificationSettings {
  frequency: 'INSTANT' | 'DAILY' | 'WEEKLY';
  newMatches: boolean;
  savedSearches: boolean;
  jobUpdates: boolean;
  deadlines: boolean;
  interviews: boolean;
  messages: boolean;
  industryUpdates: boolean;
  /** Weekly email digest of new remote jobs that match the user's remote alerts. */
  remoteDigest: boolean;
  email: boolean;
  push: boolean;
}

export interface UserSettings {
  notifications: NotificationSettings;
  theme?: 'light' | 'dark' | 'system';
  digestSentAt?: string;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  frequency: 'INSTANT',
  newMatches: true,
  savedSearches: true,
  jobUpdates: true,
  deadlines: true,
  interviews: true,
  messages: true,
  industryUpdates: true,
  remoteDigest: true,
  email: true,
  push: true,
};

export const DEFAULT_SETTINGS: UserSettings = {
  notifications: DEFAULT_NOTIFICATION_SETTINGS,
};

export interface UserProfile {
  location: string;
  skills: string[];
  technicalSkills: string[];
  professionalSkills: string[];
  transferableSkills: string[];
  education: EducationEntry[];
  experience: ExperienceEntry[];
  certifications: string[];
  languages: string[];
  careerPaths: CareerPath[];
  summary: string;
  yearsExperience: number;
  highestEducation: EducationLevel;
  desiredTitle: string;
  desiredSalaryMin: number | null;
  desiredSalaryCurrency: string;
  desiredSalaryPeriod: 'YEAR' | 'HOUR';
  preferredLocations: string[];
  workPreference: 'ANY' | 'REMOTE' | 'HYBRID' | 'ONSITE';
  /** Rank remote roles higher and non-remote roles lower in match scores. */
  remoteOnly: boolean;
  /** Where the user can work remotely ('' = no preference, 'worldwide', or a region code). */
  remoteRegion: string;
  /** Saved time zone preference such as 'UTC+2' ('' = no preference). */
  remoteTimeZone: string;
  employmentTypes: EmploymentType[];
  industries: string[];
  openToWork: boolean;
  searchable: boolean;
  resumeVisibleToEmployers: boolean;
}

export const EMPTY_PROFILE: UserProfile = {
  location: '',
  skills: [],
  technicalSkills: [],
  professionalSkills: [],
  transferableSkills: [],
  education: [],
  experience: [],
  certifications: [],
  languages: [],
  careerPaths: [],
  summary: '',
  yearsExperience: 0,
  highestEducation: 'UNKNOWN',
  desiredTitle: '',
  desiredSalaryMin: null,
  desiredSalaryCurrency: 'USD',
  desiredSalaryPeriod: 'YEAR',
  preferredLocations: [],
  workPreference: 'ANY',
  remoteOnly: false,
  remoteRegion: '',
  remoteTimeZone: '',
  employmentTypes: [],
  industries: [],
  openToWork: true,
  searchable: false,
  resumeVisibleToEmployers: false,
};

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  plan: string;
  headline: string;
  location: string;
  phone: string;
  avatarUrl: string | null;
  profile: UserProfile;
  settings: UserSettings;
  onboarded: boolean;
  suspended?: boolean;
  emailVerified: boolean;
  createdAt: string;
}

export interface JobRecord {
  id: string;
  source: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  applicationUrl: string;
  title: string;
  companyName: string;
  companyLogo: string | null;
  description: string;
  location: string;
  isRemote: boolean;
  workplaceType: WorkplaceType;
  remoteScope: RemoteScope;
  employmentType: EmploymentType;
  experienceLevel: ExperienceLevel;
  educationRequirement: EducationLevel;
  minYears: number;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  salaryRaw: string | null;
  salaryAnnualUsdMin: number | null;
  salaryAnnualUsdMax: number | null;
  skillsRequired: string[];
  skillsPreferred: string[];
  requirements: string[];
  benefits: string[];
  industry: string;
  category: string;
  tags: string[];
  postedAt: string | null;
  expiresAt: string | null;
  discoveredAt: string;
  lastSeenAt: string;
  lastCheckedAt: string;
  isActive: boolean;
  status: string;
  employerId: string | null;
  fingerprint: string;
  createdAt: string;
  updatedAt: string;
}

export interface MatchBreakdown {
  skills: number | null;
  experience: number | null;
  education: number | null;
  certifications: number | null;
  location: number | null;
  salary: number | null;
  preferences: number | null;
  title: number | null;
}

export interface JobMatch {
  score: number;
  breakdown: MatchBreakdown;
  matchedSkills: string[];
  missingSkills: string[];
  metRequirements: string[];
  missingRequirements: string[];
  reasons: string[];
  missingPreferred: string[];
  /** Concrete things the candidate can add or change to improve this score. */
  improvementTips?: string[];
}

export interface JobWithMatch extends JobRecord {
  match?: JobMatch | null;
  saved?: boolean;
  applicationStatus?: ApplicationStatus | null;
}

export interface NormalizedJob {
  source: string;
  sourceName: string;
  sourceId: string;
  sourceUrl: string;
  applicationUrl: string;
  title: string;
  companyName: string;
  companyLogo?: string | null;
  description: string;
  location: string;
  isRemote: boolean;
  workplaceType: WorkplaceType;
  remoteScope?: RemoteScope;
  employmentType: EmploymentType;
  experienceLevel: ExperienceLevel;
  educationRequirement: EducationLevel;
  minYears: number;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  salaryPeriod?: string | null;
  salaryRaw?: string | null;
  salaryAnnualUsdMin?: number | null;
  salaryAnnualUsdMax?: number | null;
  skillsRequired: string[];
  skillsPreferred: string[];
  requirements: string[];
  benefits: string[];
  industry: string;
  category: string;
  tags: string[];
  postedAt?: Date | null;
  expiresAt?: Date | null;
  fingerprint: string;
  dedupeKey?: string;
}
