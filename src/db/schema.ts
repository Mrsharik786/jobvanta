import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  CareerPath,
  EducationEntry,
  ExperienceEntry,
  NotificationSettings,
  ParsedResume,
  UserProfile,
  UserSettings,
} from '@/lib/types';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    name: text('name').notNull(),
    role: text('role').notNull().default('USER'),
    plan: text('plan').notNull().default('FREE'),
    headline: text('headline').notNull().default(''),
    location: text('location').notNull().default(''),
    phone: text('phone').notNull().default(''),
    avatarUrl: text('avatar_url'),
    profile: jsonb('profile').$type<UserProfile>().notNull().default(sql`'{}'::jsonb`),
    settings: jsonb('settings').$type<UserSettings>().notNull().default(sql`'{}'::jsonb`),
    onboarded: boolean('onboarded').notNull().default(false),
    suspended: boolean('suspended').notNull().default(false),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex('users_email_unique').on(t.email), index('users_role_idx').on(t.role)],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('sessions_token_hash_unique').on(t.tokenHash), index('sessions_user_idx').on(t.userId)],
);

export const resumes = pgTable(
  'resumes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull().default(0),
    storageKey: text('storage_key'),
    isPrimary: boolean('is_primary').notNull().default(false),
    parseStatus: text('parse_status').notNull().default('PENDING'),
    rawText: text('raw_text').notNull().default(''),
    parsedData: jsonb('parsed_data').$type<ParsedResume>().notNull().default(sql`'{}'::jsonb`),
    atsScore: integer('ats_score').notNull().default(0),
    source: text('source').notNull().default('UPLOAD'),
    ...timestamps,
  },
  (t) => [index('resumes_user_idx').on(t.userId)],
);

export const companies = pgTable(
  'companies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    logoKey: text('logo_key'),
    logoMime: text('logo_mime'),
    website: text('website').notNull().default(''),
    industry: text('industry').notNull().default(''),
    size: text('size').notNull().default(''),
    description: text('description').notNull().default(''),
    location: text('location').notNull().default(''),
    verificationStatus: text('verification_status').notNull().default('UNVERIFIED'),
    verificationNote: text('verification_note').notNull().default(''),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex('companies_user_unique').on(t.userId), uniqueIndex('companies_slug_unique').on(t.slug)],
);

export const jobs = pgTable(
  'jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    source: text('source').notNull(),
    sourceId: text('source_id').notNull(),
    sourceName: text('source_name').notNull().default(''),
    sourceUrl: text('source_url').notNull(),
    applicationUrl: text('application_url').notNull(),
    title: text('title').notNull(),
    companyName: text('company_name').notNull(),
    companyLogo: text('company_logo'),
    description: text('description').notNull().default(''),
    location: text('location').notNull().default(''),
    isRemote: boolean('is_remote').notNull().default(false),
    workplaceType: text('workplace_type').notNull().default('UNKNOWN'),
    remoteScope: text('remote_scope').notNull().default('UNKNOWN'),
    employmentType: text('employment_type').notNull().default('OTHER'),
    experienceLevel: text('experience_level').notNull().default('UNKNOWN'),
    educationRequirement: text('education_requirement').notNull().default('UNKNOWN'),
    minYears: integer('min_years').notNull().default(0),
    salaryMin: integer('salary_min'),
    salaryMax: integer('salary_max'),
    salaryCurrency: text('salary_currency'),
    salaryPeriod: text('salary_period'),
    salaryRaw: text('salary_raw'),
    salaryAnnualUsdMin: integer('salary_annual_usd_min'),
    salaryAnnualUsdMax: integer('salary_annual_usd_max'),
    skillsRequired: jsonb('skills_required').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    skillsPreferred: jsonb('skills_preferred').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    requirements: jsonb('requirements').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    benefits: jsonb('benefits').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    industry: text('industry').notNull().default(''),
    category: text('category').notNull().default(''),
    tags: jsonb('tags').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    postedAt: timestamp('posted_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    discoveredAt: timestamp('discovered_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }).notNull().defaultNow(),
    isActive: boolean('is_active').notNull().default(true),
    status: text('status').notNull().default('ACTIVE'),
    employerId: uuid('employer_id').references(() => companies.id, { onDelete: 'set null' }),
    fingerprint: text('fingerprint').notNull(),
    /** Conservative cross-source duplicate key (company + role + hiring location). */
    dedupeKey: text('dedupe_key').notNull().default(''),
    /** When this row is a duplicate copy, the active listing that represents the role. */
    duplicateOfId: uuid('duplicate_of_id'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('jobs_source_source_id_unique').on(t.source, t.sourceId),
    index('jobs_status_idx').on(t.status),
    index('jobs_discovered_idx').on(t.discoveredAt),
    index('jobs_fingerprint_idx').on(t.fingerprint),
    index('jobs_employer_idx').on(t.employerId),
    index('jobs_source_idx').on(t.source),
    index('jobs_remote_scope_idx').on(t.remoteScope),
    index('jobs_dedupe_key_idx').on(t.dedupeKey),
    index('jobs_duplicate_of_idx').on(t.duplicateOfId),
    index('jobs_location_idx').on(t.location),
    index('jobs_title_idx').on(t.title),
  ],
);

export const savedJobs = pgTable(
  'saved_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('saved_jobs_user_job_unique').on(t.userId, t.jobId)],
);

export const applications = pgTable(
  'applications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id').references(() => jobs.id, { onDelete: 'set null' }),
    status: text('status').notNull().default('SAVED'),
    source: text('source').notNull().default('JOBVANTA'),
    resumeId: uuid('resume_id').references(() => resumes.id, { onDelete: 'set null' }),
    coverLetter: text('cover_letter').notNull().default(''),
    tailoredResume: text('tailored_resume').notNull().default(''),
    notes: text('notes').notNull().default(''),
    employerNotes: text('employer_notes').notNull().default(''),
    shortlisted: boolean('shortlisted').notNull().default(false),
    interviewAt: timestamp('interview_at', { withTimezone: true }),
    recruiterName: text('recruiter_name').notNull().default(''),
    recruiterEmail: text('recruiter_email').notNull().default(''),
    reminderAt: timestamp('reminder_at', { withTimezone: true }),
    reminderSent: boolean('reminder_sent').notNull().default(false),
    interviewReminderSent: boolean('interview_reminder_sent').notNull().default(false),
    appliedAt: timestamp('applied_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('applications_user_job_unique').on(t.userId, t.jobId),
    index('applications_user_status_idx').on(t.userId, t.status),
    index('applications_job_idx').on(t.jobId),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    link: text('link').notNull().default(''),
    dedupeKey: text('dedupe_key'),
    readAt: timestamp('read_at', { withTimezone: true }),
    emailSentAt: timestamp('email_sent_at', { withTimezone: true }),
    pushSentAt: timestamp('push_sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('notifications_dedupe_unique').on(t.dedupeKey),
    index('notifications_user_idx').on(t.userId, t.createdAt),
  ],
);

export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('push_subscriptions_endpoint_unique').on(t.endpoint), index('push_subscriptions_user_idx').on(t.userId)],
);

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    content: text('content').notNull(),
    jobs: jsonb('jobs').$type<unknown[]>(),
    meta: jsonb('meta').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('chat_messages_user_idx').on(t.userId, t.createdAt)],
);

export const jobReports = pgTable('job_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  jobId: uuid('job_id')
    .notNull()
    .references(() => jobs.id, { onDelete: 'cascade' }),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  reason: text('reason').notNull(),
  details: text('details').notNull().default(''),
  status: text('status').notNull().default('OPEN'),
  adminNote: text('admin_note').notNull().default(''),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const discoveryRuns = pgTable(
  'discovery_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    source: text('source').notNull(),
    trigger: text('trigger').notNull().default('manual'),
    status: text('status').notNull().default('RUNNING'),
    fetched: integer('fetched').notNull().default(0),
    inserted: integer('inserted').notNull().default(0),
    updated: integer('updated').notNull().default(0),
    closed: integer('closed').notNull().default(0),
    skipped: integer('skipped').notNull().default(0),
    error: text('error'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    durationMs: integer('duration_ms'),
  },
  (t) => [index('discovery_runs_source_idx').on(t.source, t.startedAt)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email').notNull().default(''),
    action: text('action').notNull(),
    targetType: text('target_type').notNull().default(''),
    targetId: text('target_id').notNull().default(''),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    ip: text('ip').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('audit_logs_created_idx').on(t.createdAt), index('audit_logs_actor_idx').on(t.actorId)],
);

export const aiUsage = pgTable(
  'ai_usage',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    operation: text('operation').notNull(),
    provider: text('provider').notNull().default('local'),
    model: text('model').notNull().default(''),
    tokensIn: integer('tokens_in').notNull().default(0),
    tokensOut: integer('tokens_out').notNull().default(0),
    durationMs: integer('duration_ms').notNull().default(0),
    success: boolean('success').notNull().default(true),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('ai_usage_created_idx').on(t.createdAt)],
);

export const outreachMessages = pgTable('outreach_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id')
    .notNull()
    .references(() => companies.id, { onDelete: 'cascade' }),
  employerUserId: uuid('employer_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  candidateUserId: uuid('candidate_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  applicationId: uuid('application_id').references(() => applications.id, { onDelete: 'set null' }),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const authTokens = pgTable(
  'auth_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('auth_tokens_token_hash_unique').on(t.tokenHash), index('auth_tokens_user_type_idx').on(t.userId, t.type)],
);

export const savedSearches = pgTable(
  'saved_searches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    params: jsonb('params').$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    alertsEnabled: boolean('alerts_enabled').notNull().default(true),
    lastNotifiedAt: timestamp('last_notified_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('saved_searches_user_idx').on(t.userId), index('saved_searches_alerts_idx').on(t.alertsEnabled)],
);

export const companyFollows = pgTable(
  'company_follows',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    companyKey: text('company_key').notNull(),
    companyName: text('company_name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('company_follows_user_key_unique').on(t.userId, t.companyKey),
    index('company_follows_key_idx').on(t.companyKey),
  ],
);

export const companyMembers = pgTable('company_members', {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('RECRUITER'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('company_members_company_user_unique').on(t.companyId, t.userId), index('company_members_user_idx').on(t.userId)],
);

export const interviewSlots = pgTable(
  'interview_slots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    startAt: timestamp('start_at', { withTimezone: true }).notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(45),
    mode: text('mode').notNull().default('VIDEO'),
    location: text('location').notNull().default(''),
    note: text('note').notNull().default(''),
    status: text('status').notNull().default('PROPOSED'),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('interview_slots_application_idx').on(t.applicationId), index('interview_slots_status_idx').on(t.status)],
);

export const applicationScorecards = pgTable(
  'application_scorecards',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull().default(0),
    recommendation: text('recommendation').notNull().default('NEUTRAL'),
    strengths: text('strengths').notNull().default(''),
    concerns: text('concerns').notNull().default(''),
    ...timestamps,
  },
  (t) => [uniqueIndex('application_scorecards_app_author_unique').on(t.applicationId, t.authorUserId), index('application_scorecards_app_idx').on(t.applicationId)],
);

export const platformSettings = pgTable('platform_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type UserRow = typeof users.$inferSelect;
export type ResumeRow = typeof resumes.$inferSelect;
export type CompanyRow = typeof companies.$inferSelect;
export type JobRow = typeof jobs.$inferSelect;
export type ApplicationRow = typeof applications.$inferSelect;
export type NotificationRow = typeof notifications.$inferSelect;
