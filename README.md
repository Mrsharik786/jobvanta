# JOBVANTA

JOBVANTA is a full-stack job discovery, matching, application tracking, employer hiring, and career assistant platform. It is built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Drizzle ORM, and PostgreSQL (with embedded PGlite for local development).

Every listing is real: jobs come from official company career APIs (Greenhouse, Ashby, Lever), public job feeds (Arbeitnow), optional licensed APIs (Adzuna, USAJOBS), or employers who post directly on JOBVANTA. Match scores are labeled estimates calculated from the candidate's own profile, with a visible breakdown. JOBVANTA never scrapes LinkedIn or Indeed, never invents jobs, and never claims to submit an application to an external site.

## Features

**For job seekers**
- Email/password accounts with secure sessions, role-based access, rate limits, and same-origin protection.
- Resume upload (PDF, DOCX, TXT, up to 8 MB) with text extraction and structured parsing: skills, experience, education, certifications, languages, career paths, and ATS suggestions. Files are stored privately and served only to their owner.
- Guided resume builder for candidates without a resume, plus a structured resume editor that updates the profile when the primary resume changes.
- Home feed with categories: Best Matches, Recent Jobs, Near Me, Remote, Entry-Level, No Experience Required, Internships, Apprenticeships, High-Paying, Matching My Skills, and Jobs I May Qualify For.
- Advanced job search with keyword, location, workplace type, employment type, experience level, industry, source, salary threshold, date posted, and sorting, with pagination.
- Transparent match scoring across required/preferred skills, experience, education, certifications, location, salary, title alignment, and stated preferences. Missing information lowers the score instead of being guessed.
- AI application tools on every job: cover letter, tailored resume, interview prep, and recruiter message. Works with a configured AI provider, or with the built-in deterministic analysis engine when no key is set.
- AI Career Assistant with persisted conversation history that searches real jobs in the database for salary, remote, location, internships, entry-level, skills-gap, no-degree, and interview-prep questions.
- Application tracker with nine stages (Saved through Hired), interview dates, follow-up reminders, recruiter details, notes, cover letters, tailored resumes, resume selection, and an external-vs-JOBVANTA source note.
- Saving a job or marking an external application as applied updates the tracker. JOBVANTA-hosted jobs accept real in-app applications that include a chosen resume, cover letter, and profile details.
- Settings for profile, job preferences, notification frequency/types, discoverability consent, browser push, and data export/account deletion.

**For employers**
- Employer accounts with a company profile, logo upload, and manual admin verification request.
- Job listing CRUD with structured pay, workplace, experience, education, skills, requirements, benefits, industry, and closing date. Active listings appear immediately in job search.
- Applicant pipeline with candidate profile, resume summary, cover letter, private notes, stage changes that notify candidates, and direct JOBVANTA messages.
- Candidate search limited strictly to users who opted in (`searchable` + `openToWork`). Contact details and resume files are never exposed in candidate search.
- Messages and status updates are delivered through in-app notifications; optional email and browser push deliver them when configured.

**For administrators**
- Dashboard with platform counts, source breakdown, top skills, recent runs, users, and audit activity.
- User management: search, role changes, plan changes, suspend/restore (revokes sessions), and permanent deletion with private file cleanup.
- Employer verification workflow with candidate notification.
- Job moderation and report resolution (dismiss, resolve, or resolve and remove the listing).
- Discovery control: view adapter readiness, run all or one source, enable/disable sources, inspect recent runs.
- Integration status for AI, Baseten, Resend email, Web Push, Upstash cache, database, and cron — secrets are only read from environment variables and never shown.
- AI usage analytics, platform settings (JSON key/value), system health, and searchable audit log.

## Getting started

Requirements: Node.js 20+ (Node 24 recommended), npm, and optionally a PostgreSQL database. Without `DATABASE_URL`, JOBVANTA uses embedded PGlite stored in `.data/pg`.

```bash
npm install
cp .env.example .env.local
# Edit .env.local: set AUTH_SECRET, CRON_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm run setup      # creates tables, seeds the admin, runs live job discovery
npm run dev        # http://localhost:3000
```

`npm run setup` runs `db:seed` (creates the admin account; safe to re-run) and `discover` (fetches live jobs from configured sources). Discovery needs outbound network access to the public job APIs.

Useful scripts:

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server on `0.0.0.0:3000`. |
| `npm run build` / `npm start` | Production build and server. |
| `npm run typecheck` | TypeScript check. |
| `npm run db:generate` | Generate Drizzle migrations after schema changes. |
| `npm run db:seed` | Create/update the admin account from `ADMIN_EMAIL` / `ADMIN_PASSWORD`. |
| `npm run discover` | Run job discovery once. |
| `npm run worker` | Run discovery + reminder jobs on an interval (local alternative to cron). |

## Environment variables

All keys are documented in `.env.example`.

- **Core:** `DATABASE_URL` (optional locally), `AUTH_SECRET`, `APP_URL`, `CRON_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_EMAILS`.
- **AI (optional):** `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_PROVIDER`, or Baseten (`BASETEN_API_KEY`, `BASETEN_MODEL_ID`, `BASETEN_API_URL`). Without these, built-in analysis runs everything.
- **Discovery:** `GREENHOUSE_BOARDS`, `LEVER_BOARDS`, `ASHBY_BOARDS`, `ARBEITNOW_PAGES`, `MAX_JOBS_PER_SOURCE`, `DISCOVERY_PER_PAGE`. Optional licensed feeds: `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `ADZUNA_COUNTRY`, `USAJOBS_API_KEY`, `USAJOBS_EMAIL`. Remotive is intentionally not included because of its terms of use.
- **Email (optional):** `RESEND_API_KEY`, `EMAIL_FROM`.
- **Push (optional):** `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
- **Shared cache/rate limits (optional):** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`. Without it, an in-process cache is used.
- **Worker:** `WORKER_INTERVAL_MS`, `ENABLE_LOCAL_WORKER`.

## Scheduled jobs and deployment

- `GET|POST /api/cron/discover` — runs discovery for all enabled sources, then reminder notifications.
- `GET|POST /api/cron/reminders` — sends due follow-up reminders, interview reminders, and daily/weekly digests.

Both require `Authorization: Bearer $CRON_SECRET` (or `x-cron-secret`). Example schedules: discovery every 6 hours, reminders hourly. On Vercel, add these as Cron Jobs or use any scheduler. For a self-hosted server, `npm run worker` can run them continuously.

Production notes:
- Set `DATABASE_URL` to PostgreSQL and run migrations from `drizzle/` (for example `npx drizzle-kit migrate`), or apply the SQL files in order.
- Set `APP_URL` to your public origin so job links and emails use the right domain.
- Uploads are stored under `.data/uploads`; mount a persistent, private volume and back it up. They are served only through authorized API routes.
- Set `AUTH_SECRET` and `CRON_SECRET` to long random strings. Only the admin seed uses `ADMIN_PASSWORD`.
- `next.config.ts` allows preview/tunnel origins for the dev client via `ALLOWED_DEV_ORIGINS` and the hosted preview domains. This only affects development. API same-origin checks accept the request host, `X-Forwarded-Host`, `APP_URL`, configured origins, and hosted preview domains.

## Project structure

```
src/app/                 Pages (landing, auth, job seeker, employer, admin) and API routes
src/components/          Client and server UI components
src/db/                  Drizzle schema and database connection (pg or PGlite)
src/lib/ai/              AI provider, resume/application generators, career assistant
src/lib/jobs/            Taxonomy, normalization, matching, search, discovery, adapters
src/lib/resume/          File extraction, parsing, formatting, serialization
src/lib/                 Auth, API helpers, schemas, notifications, email, push, storage, cache
drizzle/                 SQL migrations
scripts/                 Seed, discovery, worker, and core smoke check
public/                  Icons and service worker
```

## Honest limitations

- External listings open the employer's official application page. Marking "I applied" only records your own application in the tracker.
- Match scores and ATS suggestions are guidance estimated from the profile you provide, not hiring predictions.
- Email, browser push, external AI, Upstash, Adzuna, and USAJOBS are optional and inactive until their credentials are configured. The app works end-to-end without them.
- Listings are refreshed by discovery; a source may remove a role before JOBVANTA's next run. Always confirm details on the original listing.
- The optional email/push/AI paths are implemented and typechecked, but were not live-tested in this environment because no provider keys were supplied.
