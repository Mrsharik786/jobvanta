# JOBVANTA

JOBVANTA is a full-stack job discovery, matching, application tracking, employer hiring, and career assistant platform. It is built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Drizzle ORM, and PostgreSQL (with embedded PGlite for local development).

Every listing is real: jobs come from official company career APIs (Greenhouse, Ashby, Lever, Workday, SmartRecruiters, Workable, Recruitee, Personio, Teamtailor), public job feeds (Arbeitnow), remote-first job boards (Remote OK, Himalayas, We Work Remotely), optional licensed APIs (Adzuna, USAJOBS), or employers who post directly on JOBVANTA. Match scores are labeled estimates calculated from the candidate's own profile, with a visible breakdown. JOBVANTA never scrapes LinkedIn or Indeed, never invents jobs, and never claims to submit an application to an external site.

## Features

**For job seekers**
- Email/password accounts with secure sessions, role-based access, rate limits, and same-origin protection.
- Email verification and password reset with single-use, hashed links. Links are delivered by Resend when configured; local development shows the link instead of sending mail (never in production).
- Resume upload (PDF, DOCX, TXT, up to 8 MB) with text extraction and structured parsing: skills, experience, education, certifications, languages, career paths, and ATS suggestions. Files are stored privately and served only to their owner.
- Guided resume builder for candidates without a resume, plus a structured resume editor that updates the profile when the primary resume changes.
- Multiple resumes with a side-by-side comparison of ATS score, skills, experience, education, certifications, and languages.
- Home feed with categories: Best Matches, Recent Jobs, Near Me, Remote, Entry-Level, No Experience Required, Internships, Apprenticeships, High-Paying, Matching My Skills, and Jobs I May Qualify For.
- Advanced job search with keyword, location, country (estimated from the listing location text), pay currency, workplace type, employment type, experience level, industry, source, salary threshold, date posted, and sorting, with pagination. Keyword search uses PostgreSQL full-text search with a GIN index plus substring matching for partial words.
- Saved searches with optional alerts: when discovery inserts a new job that matches a saved search, the user gets an in-app notification (and email or push if configured).
- Nomad Center (`/nomad`): a remote-only hub and public page for visitors. It shows live remote-work stats, remote categories (Best for Me, High Paying, Entry Level, Flexible Work, No Degree Needed), and remote filters for region text, remote eligibility, country, pay currency, company, work-from country, time-zone overlap, employment type, pay, and date posted. Remote eligibility labels (Worldwide, Region limited, Country only, Region not stated) are read from the listing location and text only. The hub includes one-click remote alerts, saved remote searches, a remote-hiring company list, a remote skills gap panel, remote pay insights (hourly and yearly pay, pay by level, role, eligibility, and country, remote vs on-site), and remote work preferences (remote-only, region, time zone) used in match scores and the time-zone filter. It only shows listings marked remote by their source; hybrid and on-site roles never appear there.
- Work-from-country check: pick your country to keep worldwide listings, listings open to your country or region, and listings that do not state a region. Each card shows whether the listing says it is open to your country or needs a region check. The result is read from listing text, not a promise from the employer.
- Remote eligibility evidence and feedback: each job page shows the exact location or sentence behind its remote label and lets you suggest a different label for moderation. Duplicate copies of the same remote role across job boards are grouped into one card (different locations and seniority stay separate), and the job page lists the other sources.
- Freshness and source health: cards show new and closing-soon badges plus the last check time. Nomad Center shows source sync status, failed syncs, stale feeds, and the last update time.
- Public remote company pages (`/nomad/companies/[slug]`): active remote roles, stated pay, eligibility mix, sources, and top skills for each remote-hiring company. Signed-in users can follow a company and get an alert when a new remote job from it is discovered. Company pages show a Load more button when more remote roles are available.
- Followed companies (`/nomad/following`): signed-in list of the companies you follow, with live active remote job counts, the newest remote role, a link to the company page and Nomad filter, and one-click unfollow.
- Weekly remote update (`/nomad/weekly`): remote-only jobs added in the last 7 days, plus real counts from those listings, with a Load more button. Users with remote saved-search alerts can get a weekly email digest when email delivery is configured. The digest has an HTML and plain-text version with stated pay notes, top remote-hiring companies, new jobs from followed companies first, and a signed one-click unsubscribe link. Mail apps also get `List-Unsubscribe` and `List-Unsubscribe-Post` headers. Users who turned off email, or turned off every email topic, get no digest. In Settings → Notifications, users can turn the weekly digest on or off and send themselves a real test digest.
- Automatic job updater: the Node.js server starts an updater at launch (and every `AUTO_UPDATE_INTERVAL_MINUTES`, default 20) when the last successful discovery is older than the interval. New live listings go through the same dedupe, alerts, company-follower alerts, and cache refresh as cron and the worker. A database lock (`platform_settings` key `nomad.updaterLock`) stops two app instances from running the updater at the same time. Turn it off with `AUTO_UPDATER=off`.
- Transparent match scoring across required/preferred skills, experience, education, certifications, location, salary, title alignment, and stated preferences. Missing information lowers the score instead of being guessed. The job page shows the reasons and concrete tips to improve the score.
- Skill plan: compares the user's skills with skills listed in active jobs for their target role, ranks gaps by demand, and links to free learning resources for common skills.
- Pay insights: real pay statistics (medians, quartiles, by seniority, top employers and locations) from active listings that state pay, converted to yearly USD with fixed exchange rates, with sample sizes shown.
- AI application tools on every job: cover letter, tailored resume, interview prep, and recruiter message. Works with a configured AI provider, or with the built-in deterministic analysis engine when no key is set.
- AI Career Assistant with persisted conversation history that searches real jobs in the database for salary, remote, location, internships, entry-level, skills-gap, no-degree, and interview-prep questions.
- Application tracker with eight stages (Saved through Hired), interview dates, follow-up reminders, recruiter details, notes, cover letters, tailored resumes, resume selection, and an external-vs-JOBVANTA source note.
- Tracker insights: submitted count, response rate, interview rate, offer rate, stage funnel, and breakdown by source.
- Interview scheduling: employers propose time slots; candidates accept or decline in the tracker. Accepting moves the application to Interview Scheduled and sets the interview time. Confirmed interviews can be downloaded as a calendar (.ics) file.
- Saving a job or marking an external application as applied updates the tracker. JOBVANTA-hosted jobs accept real in-app applications that include a chosen resume, cover letter, and profile details.
- Settings for profile, job preferences, notification frequency/types, discoverability consent, browser push, and data export/account deletion.

**For employers**
- Employer accounts with a company profile, logo upload, and manual admin verification request.
- Team accounts: a company owner can add other employer accounts as recruiters. Recruiters share the company's jobs, applicants, shortlists, scorecards, candidate search, and messages. Only the owner manages the team.
- Shortlists, private team scorecards (1–5 stars, recommendation, strengths, concerns), and a side-by-side comparison of up to four applicants.
- Job listing CRUD with structured pay, workplace, experience, education, skills, requirements, benefits, industry, and closing date. Active listings appear immediately in job search.
- Applicant pipeline with candidate profile, resume summary, cover letter, private notes, stage changes that notify candidates, direct JOBVANTA messages, and interview time proposals.
- Candidate search limited strictly to users who opted in (`searchable` + `openToWork`). Contact details and resume files are never exposed in candidate search.
- Messages and status updates are delivered through in-app notifications; optional email and browser push deliver them when configured.

**For administrators**
- Dashboard with platform counts, source breakdown, top skills, recent runs, users, and audit activity.
- User management: search, role changes, plan changes, suspend/restore (revokes sessions), and permanent deletion with private file cleanup.
- Employer verification workflow with candidate notification.
- Job moderation and report resolution (dismiss, resolve, or resolve and remove the listing).
- Discovery control: view adapter readiness, run all or one source, enable/disable sources, inspect recent runs.
- Job updater page (`/admin/updater`): last run time and result, database lock status, automatic updater schedule, and a Run now button that uses the same lock. Recent discovery runs are listed with their trigger and per-source results.
- Integration status for AI, Baseten, Resend email, Web Push, Upstash cache, database, and cron — secrets are only read from environment variables and never shown.
- AI usage analytics, platform settings (JSON key/value), system health, and searchable audit log.
- CSV export of the newest 5,000 rows for the audit log, discovery runs, and AI usage.
- Per-plan daily limits on external AI calls (defaults: Free 25, Pro 150, Admin unlimited). Limits apply only when an external AI provider is configured; the built-in engine is never capped.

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
| `npm test` | Unit tests (matching, parsing, salary extraction, schemas, helpers, and the updater database lock). |
| `npm run db:generate` | Generate Drizzle migrations after schema changes. |
| `npm run db:seed` | Create/update the admin account from `ADMIN_EMAIL` / `ADMIN_PASSWORD`. |
| `npm run discover` | Run job discovery once. |
| `npm run worker` | Run discovery + reminder jobs on an interval (local alternative to cron). |

## Environment variables

All keys are documented in `.env.example`.

- **Core:** `DATABASE_URL` (optional locally), `AUTH_SECRET`, `APP_URL`, `CRON_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_EMAILS`.
- **AI (optional):** `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_PROVIDER`, or Baseten (`BASETEN_API_KEY`, `BASETEN_MODEL_ID`, `BASETEN_API_URL`). Without these, built-in analysis runs everything.
- **Discovery:** `GREENHOUSE_BOARDS`, `LEVER_BOARDS`, `ASHBY_BOARDS`, `ARBEITNOW_PAGES`, `WORKDAY_BOARDS` (`tenant|site|wdN`), `SMARTRECRUITERS_COMPANIES`, `WORKABLE_ACCOUNTS`, `RECRUITEE_COMPANIES`, `RECRUITEE_API_TOKEN`, `PERSONIO_COMPANIES`, `TEAMTAILOR_COMPANIES`, `MAX_JOBS_PER_SOURCE`, `DISCOVERY_PER_PAGE`. Optional licensed feeds: `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `ADZUNA_COUNTRY`, `USAJOBS_API_KEY`, `USAJOBS_EMAIL`. Built-in remote-first feeds that need no key: Remote OK, Himalayas, and We Work Remotely. Remotive is intentionally not included because of its terms of use. The career-site adapters and remote-first feeds come with verified public sources as defaults; set a variable to an empty value to skip that source.
- **Email (optional):** `RESEND_API_KEY`, `EMAIL_FROM`. Needed to deliver password reset, email verification, saved-search alerts, and other notification emails. Local development without keys logs the reset or verification link to the server console. For quick local tests, use Resend's test sender `JOBVANTA <onboarding@resend.dev>`; Resend then delivers only to the email address of the Resend account owner. To email any user, verify a domain in Resend and set `EMAIL_FROM` to an address on that domain. See [Email delivery with Resend](#email-delivery-with-resend).
- **Push (optional):** `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
- **Shared cache/rate limits (optional):** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`. Without it, an in-process cache is used.
- **Updater and worker:** `AUTO_UPDATER` (default on), `AUTO_UPDATE_INTERVAL_MINUTES` (default 20, range 5–1440), `WORKER_INTERVAL_MS`, `ENABLE_LOCAL_WORKER`.

### Email delivery with Resend

Resend's test sender (`onboarding@resend.dev`) sends only to the email address of the Resend account owner. To send digest and alert emails to any user, verify a domain you own and send from it.

1. **Create an API key.** In Resend, open [API Keys](https://resend.com/api-keys), create a key with **Sending access**, and save it on the server as `RESEND_API_KEY` (host environment or secret store, never in the repository).
2. **Add your domain.** In Resend, open [Domains](https://resend.com/domains), choose **Add Domain**, and enter a domain you control. A subdomain such as `notifications.example.com` works well. Copy the DNS records Resend shows into your DNS provider exactly as given (DKIM and SPF; for a CNAME record, turn off proxy features such as Cloudflare's orange cloud). Wait until Resend marks the domain as verified; this often takes minutes but can take up to 72 hours. Add a DMARC record when you can; Resend recommends it for deliverability.
3. **Set the sender.** Set `EMAIL_FROM` to an address on the verified domain, for example `EMAIL_FROM=JOBVANTA <notifications@yourdomain.com>`. If you verified a subdomain, the sender must use that subdomain (for example `hello@notifications.example.com`), not the root domain.
4. **Restart and test.** Restart the server so it reads the new values. Sign in as any JOBVANTA user, open **Settings → Notifications**, and select **Send me a test digest**. The `[Test]` email should arrive at that user's address.

If Resend refuses the send, the test card shows Resend's reason and what to change. Common cases: `API key is invalid` means create a new key and update `RESEND_API_KEY`; `You can only send testing emails…` means `EMAIL_FROM` still uses `onboarding@resend.dev`; `… domain is not verified` means finish DNS verification and make `EMAIL_FROM` use the verified domain. Resend's [Logs](https://resend.com/logs) show each delivery.

## Scheduled jobs and deployment

- `GET|POST /api/cron/discover` — runs discovery for all enabled sources, then reminder notifications, then the weekly remote digest when it is due.
- `GET|POST /api/cron/reminders` — sends due follow-up reminders, interview reminders, and daily/weekly digests.

The Node.js server also runs the built-in automatic updater on its own: it checks discovery runs shortly after startup and every `AUTO_UPDATE_INTERVAL_MINUTES` (default 20), so new jobs are added as feeds change even without an external schedule. `AUTO_UPDATER=off` disables it. `npm run worker` is still available as a separate process for self-hosted setups.

Both cron routes require `Authorization: Bearer $CRON_SECRET` (or `x-cron-secret`). Example schedules: discovery every 6 hours, reminders hourly. A `vercel.json` with these two cron schedules is included; Vercel sends `CRON_SECRET` automatically when that environment variable is set. For other hosts, add the schedules in their dashboard, or run `npm run worker` on a self-hosted server.

The app is ready to deploy, and a Render Blueprint (`render.yaml`) is included (see [Deploy on Render](#deploy-on-render)). To go live on any host you need a host account, a managed PostgreSQL database (`DATABASE_URL`), a long `AUTH_SECRET` and `CRON_SECRET`, a public `APP_URL` (or `RENDER_EXTERNAL_URL` on Render), and, for real email delivery, a verified sending domain with `RESEND_API_KEY` and `EMAIL_FROM`.

Production notes:
- Set `DATABASE_URL` to PostgreSQL. The app applies the migrations in `drizzle/` automatically on first database use.
- Set `APP_URL` to your public origin so job links and emails use the right domain. On Render, `RENDER_EXTERNAL_URL` is used when `APP_URL` is empty.
- Uploads are stored under `UPLOAD_DIR` (`.data/uploads` by default); mount a persistent, private volume and back it up. They are served only through authorized API routes.
- Set `AUTH_SECRET` and `CRON_SECRET` to long random strings. Only the admin seed uses `ADMIN_PASSWORD`; `npm run db:seed` creates the admin account and skips it when it already exists.
- `npm start` listens on the `PORT` environment variable (3000 when it is empty), so hosts that assign a port need no change.
- `next.config.ts` allows preview/tunnel origins for the dev client via `ALLOWED_DEV_ORIGINS` and the hosted preview domains. This only affects development. API same-origin checks accept the request host, `X-Forwarded-Host`, `APP_URL`, configured origins, and hosted preview domains.

### Deploy on Render

`render.yaml` is a Render Blueprint. It creates one Node web service, one PostgreSQL database, a 1 GB disk for private uploads, and generated secrets.

1. **Create the Blueprint.** In the Render Dashboard, choose **New → Blueprint**, connect the GitHub repo `Mrsharik786/jobvanta`, and keep branch `main`. Render reads `render.yaml`.
2. **Fill the three values Render asks for:**
   - `ADMIN_EMAIL`: the email for your admin account.
   - `ADMIN_PASSWORD`: a password with 8 or more characters.
   - `ADMIN_EMAILS`: the same email as `ADMIN_EMAIL`. Accounts that register with an email in this list become admins.
3. **Apply.** Render runs `npm ci --include=dev && npm run build`, then `npm run db:seed` before each deploy. The seed applies the database migrations and creates the admin account. The app starts with `npm start` on Render's `PORT`; the health check is `/login`.
4. **Open the app.** When the deploy is live, open the service URL Render shows (`https://<service-name>.onrender.com`). Sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`, or register a new account. Links and emails use this URL automatically through `RENDER_EXTERNAL_URL`.

What the Blueprint creates:

| Item | Setting |
| --- | --- |
| Web service | `jobvanta`, Node, `starter` plan ($7/month). The plan keeps the server on and allows the disk. |
| Database | `jobvanta-db`, PostgreSQL, `basic-256mb` plan ($6/month). Set `plan: free` to try it; free databases expire 30 days after creation. |
| Disk | 1 GB at `/var/data`, with `UPLOAD_DIR=/var/data/uploads` for resumes and logos. |
| Secrets | `AUTH_SECRET` and `CRON_SECRET` are generated by Render. |
| Admin | `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_EMAILS` from step 2. |
| Updater | Runs inside the web service (`AUTO_UPDATER=on` by default). |

After the first deploy, add optional keys in the Render Dashboard under **Environment**: `RESEND_API_KEY` and `EMAIL_FROM` (see [Email delivery with Resend](#email-delivery-with-resend)), an AI key (`AI_API_KEY`), or push keys (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`). If you connect a custom domain, set `APP_URL=https://your-domain.com`.

For a free trial instead, set the web service `plan: free` and remove the `disk` block. Free web services sleep after idle time, have no persistent disk (uploaded files are lost on each deploy), and free databases expire after 30 days. If the build runs out of memory, use a larger web service plan.

## Project structure

```
src/app/                 Pages (landing, auth, job seeker, employer, admin) and API routes
src/components/          Client and server UI components
src/db/                  Drizzle schema and database connection (pg or PGlite)
src/lib/ai/              AI provider, resume/application generators, career assistant
src/lib/jobs/            Taxonomy, normalization, matching, search, discovery, adapters
src/lib/resume/          File extraction, parsing, formatting, serialization
src/lib/                 Auth, API helpers, schemas, notifications, email, push, storage, cache
drizzle/                 SQL migrations (including full-text search index)
scripts/                 Seed, discovery, worker, and core smoke check
tests/                   Unit tests (node:test)
.github/workflows/       GitHub Actions CI (typecheck, tests, build)
public/                  Icons, web manifest, offline page, and service worker
```

## Honest limitations

- External listings open the employer's official application page. Marking "I applied" only records your own application in the tracker.
- Match scores and ATS suggestions are guidance estimated from the profile you provide, not hiring predictions.
- Email, browser push, external AI, Upstash, Adzuna, and USAJOBS are optional and inactive until their credentials are configured. The app works end-to-end without them.
- Without an email key, verification and password reset emails cannot be delivered. Local development returns or logs the link for testing; production never exposes it.
- The country filter, work-from-country check, time-zone overlap filter, remote eligibility labels, and label evidence are readings of the listing location and text. They are estimates, not verified fields. Listings that do not state a region stay in "Region not stated".
- Cross-source dedupe compares normalized company, title, and hiring location. It merges clear copies (for example "Remote" and "Worldwide") but keeps different locations and seniority levels apart; an unusual wording can still appear as a separate card.
- The weekly remote email digest and the Settings test digest need `RESEND_API_KEY` and `EMAIL_FROM`; without them the digest reports `email_not_configured`, the test button shows a setup message, and no email is sent. When Resend rejects the API key or the sender (for example, the `onboarding@resend.dev` test sender only reaches the email of the Resend account), the test button shows Resend's reason and the setting to change. In-app versions of remote alerts and company-follow alerts work without email.
- Pay insights use only active listings that state pay. Pay is annualized and converted to USD with fixed exchange rates in `src/lib/jobs/normalize.ts`, so figures are approximate and sample sizes are shown. JOBVANTA never estimates missing pay.
- Tracker insights compute average days from applying to the latest update on applications that reached an interview stage. Stage history is not stored, so this is a proxy, not an exact response time.
- The app ships in English only. Global accessibility basics are in place (skip link, visible focus styles, reduced-motion support, labeled controls), but a full accessibility audit and a second language were not added.
- Listings are refreshed by discovery (automatic updater, cron, worker, or an admin run). A source can remove a role before the next run, and a feed can fail or go stale; the Nomad Center shows source sync health and last-check times. Always confirm details on the original listing.
- The optional email/push/AI paths are implemented and typechecked, but were not live-tested in this environment because no provider keys were supplied. The new career-site adapters were tested live against public boards during development.
- No hosted deployment is included; `render.yaml` is a Blueprint for your own Render account. The Render deploy path was not run in this environment.
