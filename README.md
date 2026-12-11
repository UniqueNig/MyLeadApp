# Fieldnote — Lead Outreach Workspace

A private, mobile-first outreach workspace for one freelance developer. It is being built in small phases from the Lead Outreach App PRD. The foundation, lead management, discovery/research, email safety, approval-gated sending, and follow-up workflow are in place.

## Current build phase

**Phase 10 — Hardening**

- Next.js App Router, TypeScript, and Tailwind CSS
- Single-owner password login using a bcrypt hash
- Signed, HTTP-only, 30-day session cookie
- MongoDB connection helper and database-backed login lockout
- Public `/api/health` endpoint
- Responsive light/dark workspace shell
- Manual lead add, edit, and delete
- Searchable and filterable lead list with detail pages
- CSV import with per-row validation, duplicate skipping, and a 500-row limit
- Unique website-domain and place-ID indexes
- Editable niche library with 14 starter presets, OSM tag filters, signal rules, tool lists, pitch angles, and score weights
- Saved search profiles with multiple niches and cities
- User-triggered OpenStreetMap discovery with a cached city geocoder and a user-editable business/domain exclusion list
- Manual website enrichment that respects robots.txt, rejects private-network URLs, extracts only published email addresses, and records their source URL
- Need-signal evidence, detected tools, a 0–100 lead score, and a website text snapshot capped at 4,000 characters
- Discovery runs without a paid service or API key
- In-app email format, DNS mail-route, and known disposable-domain checks; passing these checks does not confirm a mailbox exists
- Email and business-domain suppression records, with confirmation required before removal
- Tokenized public one-click unsubscribe links that immediately suppress the email and known business domain
- Lead detail actions for email checks and opt-out-link creation
- Sender profile settings for a factual identity, offer, portfolio, postal footer, and minimum score
- Personalized pending email drafts using verified, unsuppressed addresses and evidence from the business's public website or listing
- Built-in no-cost template drafting by default, with optional Gemini or Anthropic API providers configured only on the server
- Draft validation for required opt-out text, postal address, evidence, plain text, subject length, and the PRD word count
- A mobile-first approval queue with lead evidence, editable subject/body, save edits, approve, reject with reason, skip, and bulk approve
- Approval rechecks the current email, public source, suppression list, sender footer, opt-out link, score threshold, and email content before recording consent
- A secret-protected daily endpoint that searches cities around the world and the active saved profiles, finds a small batch, researches websites, checks published emails, and drafts eligible leads until the 25-draft queue target is reached
- Database locking prevents overlapping runs; repeat calls in the same Lagos calendar day are idempotent
- The protected send scheduler considers only drafts with recorded owner approval and rechecks the recipient, public email source, sender footer, opt-out token, lead score, and suppression list before each provider call
- Optional follow-up automation creates step 1 after 4 business days and step 2 after 9 business days from the initial email (at least one business day after step 1); each remains pending until owner approval
- Follow-up approval and send checks confirm the prior step was sent, the sequence is enabled, the message is shorter than the initial email, and no reply, bounce, complaint, or opt-out has stopped the sequence
- Quick lead actions mark a reply, interest, or no interest and stop further follow-ups; lead records also include a next-action date
- The protected daily job refreshes lead preparation, queues due follow-ups, records queue and response counts, and sends an idempotent owner summary email when OWNER_NOTIFY_EMAIL and Resend are configured
- The dashboard shows the lead pipeline by status, replies to follow up, daily send capacity, 7- and 30-day delivery signals, preparation status, and reply rates by niche and country
- One approved message is processed per scheduled call, with provider idempotency, safe retries, a configurable daily cap up to 100, a 10/20/35/50 warm-up ramp, weekday send windows in the configured workspace time zone, and randomized spacing
- Resend delivery, bounce, complaint, and failure events are signature-verified and deduplicated; bounces and complaints suppress the recipient, complaints pause sending, and a bounce rate above 4% across the latest 100 sends pauses sending
- The owner can pause or explicitly resume sending in Settings; the Sent page shows provider and delivery status
- Public unsubscribe and Resend webhook requests have database-backed rate limits; rate-limit keys are HMACed and expire automatically
- Webhook and unsubscribe request bodies are read with hard byte limits, including chunked requests
- Session-authenticated write requests reject cross-origin browser requests, and the app sets baseline browser security headers

The daily and send workflow files are included, but the app still needs a hosted deployment and GitHub secrets before scheduled calls can run. Automatic discovery and daily follow-up preparation will then use active saved profiles. Sending also needs a configured Resend account and a verified sender domain. You review and approve every message, and only approved drafts can enter the spaced send queue. Replies are marked with the quick lead actions; automatic inbound reply detection is not configured.

## Phase 2 manual checks

After signing in, open **Leads** and check these flows with a few business records:

1. Add a lead with a company name and a public website; confirm it appears in the list.
2. Try to add a second lead with the same website domain; confirm the app explains the duplicate.
3. Search by company, contact, or city, then filter by status.
4. Open a lead, change its notes or status, and save; confirm the detail page reflects the update.
5. Import a CSV with the documented columns, including one duplicate and one invalid row; confirm the summary reports each outcome.
6. Delete a test lead after confirming the prompt; confirm it is removed from the list.

## Phase 3 manual checks

1. Open **Find leads** and confirm the starter niche library and tag filters are present.
2. Create or edit a niche and save a search profile with several cities and niches.
3. Add a business-name or domain exclusion, then run a small search in a city you know.
4. Confirm duplicate and excluded listings are skipped and new records appear in **Leads**.
5. Open a new lead and choose **Enrich this lead**; confirm the evidence, score, snapshot, and any published email source are shown.
6. Try a site that disallows crawling in `robots.txt`; it should not be inspected. Any found email remains unverified until you run the email checks.

## Phase 4 manual checks

1. Open a lead with a published business email and choose **Verify email**; confirm the result explains that DNS checks do not prove a mailbox exists.
2. Check a known disposable address and an address on a domain without mail routing; confirm neither is marked valid.
3. Open **Suppression**, add an email and a business domain, and confirm they appear in the list.
4. Return to a matching lead and verify it; confirm suppression blocks the check and marks the address invalid.
5. Create an opt-out link from a lead, open it, and confirm the public page completes without login and reports the opt-out.
6. Confirm the opted-out email and business domain appear in **Suppression**, and the lead is marked unsubscribed.
7. Remove a suppression entry and confirm the app asks before deleting it. Re-checking the lead requires a new verification action.

## Phase 5 manual checks

1. Open **Settings** and enter your real sender name, role, portfolio URL, offer, and postal address. These details are required before drafting.
2. Make sure a lead has a public email source URL, a valid email status, a score at or above the configured threshold, and a real research observation.
3. Open that lead and choose **Generate personalized draft**. In the default template mode, this makes no external AI API call.
4. Confirm the draft includes the observed evidence, your signature and postal address, and the opt-out line. Check the displayed provider label.
5. Confirm a suppressed lead, low-score lead, unverified address, or lead without an email source is blocked from drafting.
6. Confirm no email is sent. The draft appears in the approval queue.

## Phase 6 manual checks

1. Open **Approval queue** and confirm pending drafts show the business, score, evidence, contact, and email copy.
2. Edit a subject or body and choose **Save edits**; confirm the saved copy remains after refreshing.
3. Approve one draft. Confirm it leaves the pending queue and appears in the approved count, while no email is sent.
4. Try to approve a draft after suppressing or invalidating its email; confirm approval is blocked.
5. Enter a rejection reason and reject a draft; confirm it leaves the pending queue. Rejecting without a reason should be blocked.
6. Select multiple eligible drafts and use **Approve selected**; confirm invalid drafts remain pending with their individual error.
7. Skip a draft and confirm it remains pending and reappears after a refresh.

## Phase 7 manual checks

1. Save an active search profile with at least one active niche and city.
2. Configure a private `CRON_SECRET` of at least 32 characters in the hosted environment.
3. Call `POST /api/cron/daily` with `Authorization: Bearer <CRON_SECRET>`; confirm it searches one saved niche/city pair and three cities from the worldwide list (four worldwide when there is no saved profile).
4. Confirm it researches at most 40 leads sequentially, uses the existing robots.txt and public-network checks, and drafts only leads with a published source email, passing DNS checks, sufficient score, and no suppression.
5. Call the endpoint again on the same Lagos calendar day; confirm it reports that the run already happened and creates no duplicates.
6. Fill the pending queue to 25 and confirm a later run skips discovery.
7. Confirm the queue reports the last run and that no outreach email is sent; an owner summary may be delivered if configured.

## Run locally

1. Install Node.js 20.19 or later.
2. Install packages: `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Create a free MongoDB Atlas M0 cluster and set `MONGODB_URI` to its connection string. Allow your development IP in Atlas Network Access.
5. Set `SESSION_SECRET` to a private random string of at least 32 characters. In PowerShell, generate one with:

   ```powershell
   [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
   ```

6. Start the app with `npm run dev`, then open `http://localhost:3000`.

7. Set or change the owner password by running `npm run owner:password` in a local interactive terminal. The script prompts for the password twice without echoing it, hashes it with bcrypt, and stores only the hash in the MongoDB `owner_credentials` collection. It reads `MONGODB_URI` from `.env.local`; make sure this is the same database used by Render. Use a password between 12 and 72 UTF-8 bytes. The plain password is never added to an environment file or sent to Render as an environment variable.

The app keeps private values in `.env.local`, which is ignored by git. Never commit integration keys or session secrets. `/api/health` reports whether MongoDB is configured and reachable; it does not reveal connection details.

## Free-first service plan

- **Database:** MongoDB Atlas M0
- **Hosting:** Render's free web service can host the app within its shared free instance-hour allowance; UptimeRobot can check `/api/health` every five minutes to prevent idle spin-down. Free instances can still restart and have monthly usage limits.
- **Scheduler:** GitHub Actions runs the included daily and send workflows, so no Render Cron service is needed. Private repositories use the plan's included Actions compute quota; add a hard spending cap if a payment method is on the GitHub account.
- **Discovery:** public OpenStreetMap data requires no API key. Manual searches and the daily profile rotation share the same cached city lookup and endpoint settings.
- **AI:** built-in template drafting is the default and does not call an AI API; Gemini and Anthropic are optional API providers configured through environment variables
- **Email:** local format, mail-routing, and disposable-domain checks are implemented; no paid verifier is configured. Resend sends outreach only for owner-approved drafts, includes one-click unsubscribe headers, and observes the configured cap, warm-up ramp, and health pauses; the daily summary is an internal owner notification

Free-tier limits and provider terms can change. Check the current terms before relying on a service for regular use.

### OpenStreetMap service and data terms

Each round of daily automation searches four niche/city pairs, up to five rounds per weekday, and keeps Overpass searches small. Nominatim strongly discourages periodic geocoding, requires caching, and limits regular scripts to 4 requests per minute; the worldwide cities carry their own coordinates (`src/lib/discovery/world-places.ts`), so only saved searches use it, with cached results, and the owner can switch endpoints. Review the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/) and [Overpass fair-use guidance](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html). OSM data is under ODbL; preserve the attribution link shown in the app and review the [OpenStreetMap copyright and license terms](https://www.openstreetmap.org/copyright) before redistributing a database extract.

Set `OSM_NOMINATIM_URL`, `OSM_PHOTON_URL`, or `OSM_OVERPASS_URL` to another compatible endpoint if a public service asks the app to switch or becomes unavailable. Photon is used as a free fallback when Nominatim is unavailable. Keep searches small and user-triggered.

## Environment variables

See `.env.example`. The foundation uses `MONGODB_URI` and `SESSION_SECRET`; the bcrypt owner-password hash is stored in MongoDB, not in an environment variable. Set or change it locally with `npm run owner:password`. The hosted daily and send schedulers use `CRON_SECRET`. Sending also requires `RESEND_API_KEY`, `RESEND_FROM_EMAIL` on a verified sender domain, `RESEND_WEBHOOK_SECRET`, a public HTTPS `APP_BASE_URL`, and a reply-to inbox in Settings (or `REPLY_TO_EMAIL`). Configure the Resend webhook URL as `https://<your-app-host>/api/webhooks/resend` and subscribe to `email.sent`, `email.delivered`, `email.bounced`, `email.complained`, and `email.failed`. Discovery can override the public endpoints with `OSM_NOMINATIM_URL`, `OSM_PHOTON_URL`, and `OSM_OVERPASS_URL`. To have Gemini write the drafts, set `AI_PROVIDER=gemini` and `AI_API_KEY`; `AI_MODEL` can stay empty, and the app then tries Gemini's free models in turn. `AI_PROVIDER=anthropic` also needs `AI_MODEL` and is a paid service. `template` is the default, and is used whenever the AI is busy or breaks a content rule. A third-party email-verification key is optional and is not used by the current built-in checks. Integration keys remain server-side.

## Deploy on Render with no paid services

Render's free web service runs the full Next.js app and its server routes. Connect the repository as a **Web Service** (not a static site), choose the **Free** instance, then use:

- Build command: `npm ci && npm run build`
- Start command: `npm start`
- Health check path: `/api/health`

For strict zero spend, do not select a paid instance, Render Cron, a dedicated outbound IP, or a paid workspace plan. If a payment method is already saved on Render, remove it if possible; free-usage overages can be billed when a payment method is attached. Without one, Render suspends services or pauses builds when free allowances are exhausted.

Set the Node runtime to 20.19 or later. In the web service's environment settings, add the required values from `.env.example`:

- `MONGODB_URI`
- `SESSION_SECRET`
- `CRON_SECRET`
- `APP_BASE_URL` set to the public HTTPS URL, without a trailing slash
- For sending: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `RESEND_WEBHOOK_SECRET`
- Optional: `OWNER_NOTIFY_EMAIL`, `REPLY_TO_EMAIL`, `AI_PROVIDER`, `AI_API_KEY`, and `AI_MODEL`

Generate `SESSION_SECRET` and `CRON_SECRET` independently, each with at least 32 random characters. Store secrets in the hosting dashboard, not in the repository. Set the owner password hash in the production MongoDB by running `npm run owner:password` locally with `.env.local` pointed at the same database as Render. Remove any old `AUTH_PASSWORD_HASH` variable from Render; the app no longer reads it.

To generate each secret locally, run this command twice and use a different output for each variable:

```sh
node -p "require('node:crypto').randomBytes(48).toString('base64')"
```

### MongoDB Atlas

1. Create a database user with a strong, unique password and copy the application connection string into `MONGODB_URI`.
2. In Atlas Network Access, allow your development IP while working locally. For Render, open the web service's **Connect → Outbound** panel and add its listed shared outbound IP ranges to Atlas. Do not buy Render dedicated IPs.
3. Avoid a global `0.0.0.0/0` access rule as a default. If your host requires broader access, use a narrowly scoped database user and review Atlas network controls.

Atlas requires both a database user and an allowed network source before the application can connect. See [Atlas connection setup](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/) and [IP access lists](https://www.mongodb.com/docs/atlas/security/ip-access-list/).

### Resend domain and webhook (optional until you are ready to send)

1. Add a domain you control in Resend. A dedicated sending subdomain helps keep outreach separate from your main email stream.
2. Copy the DNS records shown for that domain into your DNS provider exactly as displayed. Resend's records are specific to your account and may include DKIM, SPF, and MX. Avoid creating multiple SPF records for the same hostname; merge authorized senders into one record when necessary.
3. Wait for Resend to verify the domain, then set `RESEND_FROM_EMAIL` to an address on it.
4. Create a webhook with endpoint `https://<your-app-host>/api/webhooks/resend` and subscribe to `email.sent`, `email.delivered`, `email.bounced`, `email.complained`, and `email.failed`.
5. Copy the webhook signing secret into `RESEND_WEBHOOK_SECRET` in the web service's environment settings. The handler verifies the signature against the raw request body.

Use the record values shown in your Resend account rather than copying DNS examples from another account. See [Resend domain verification](https://resend.com/changelog/domain-verification-events) and [Resend webhook setup and verification](https://resend.com/changelog/managing-webhooks-via-api).

### Keep the Render service warm

Create a free HTTP monitor in UptimeRobot for `https://<your-app-host>/api/health`, with a five-minute interval. This endpoint checks that MongoDB is reachable, so the monitor also alerts if the database connection is unhealthy. An inbound monitor request prevents Render's 15-minute idle spin-down; it does not prevent Render from restarting a free instance or guarantee uninterrupted availability.

Render currently includes 750 free instance hours per workspace each month. One service kept active continuously uses about 720 hours in a 30-day month or 744 hours in a 31-day month, leaving little room for other free services in the same workspace. Monitor usage in Render's dashboard. See [Render free-instance limits](https://render.com/docs/free) and [UptimeRobot's free plan](https://uptimerobot.com/pricing/).

### Schedule automation with GitHub Actions

The repository includes `.github/workflows/daily-preparation.yml` and `.github/workflows/send-approved.yml`. They call the protected endpoints directly and do not create Render Cron services.

1. Create a **private** GitHub repository and push this project to its default branch. The existing `.gitignore` excludes `.env.local`; keep all environment files and keys out of GitHub.
2. In the repository, open **Settings → Secrets and variables → Actions → New repository secret**. Add:
   - `FIELDNOTE_APP_BASE_URL`: the Render HTTPS URL, with no trailing slash.
   - `FIELDNOTE_CRON_SECRET`: the same random value as `CRON_SECRET` in the Render service settings.
3. Confirm GitHub Actions is enabled for the repository. The scheduled workflows run from the default branch.
4. Run **Fieldnote daily preparation** manually once from the Actions tab. It discovers from active saved profiles and prepares drafts; it does not send outreach.
5. The daily workflow then runs on weekdays at 08:17 Lagos time. The send workflow polls every 15 minutes on weekdays during the default 09:00–16:00 Lagos send window. If you change the workspace time zone or send window, update its UTC cron schedule too.

The send workflow processes at most one message per poll and only sends a message already approved in the app. The 15-minute polling interval is intentionally modest to limit free runner usage; send volume can be lower than the app's daily cap. GitHub may delay or drop scheduled runs during busy periods, so check its Actions tab occasionally. A missed daily run can be started manually.

GitHub Free currently includes monthly compute for standard Actions runners on private repositories; usage beyond included compute can be billed if billing is enabled. At this schedule, expect about 670 short workflow runs in a 23-weekday month. The configured timeouts cap the scheduled work at roughly 1,630 Linux runner minutes in the unlikely case every run reaches its timeout. Set a GitHub Actions budget of `$0` with **Stop usage when budget limit is reached** enabled, and check the Actions usage page before adding workflows or increasing poll frequency. The budget blocks overage; if the included allowance is used up, automation stops instead of charging. If no payment method is on GitHub, Actions runs stop when the included allowance is exhausted. GitHub documents the [included usage and overage behavior](https://docs.github.com/en/billing/concepts/product-billing/github-actions) and [hard spending limits](https://docs.github.com/en/billing/how-tos/set-up-budgets).

### Resend without buying a domain

Resend's free plan currently includes 3,000 emails per month with a 100-per-day cap. Sending actual outreach still requires a domain you control and can verify in Resend. If you already own a domain, use it and copy the account-specific DNS records Resend shows. If you do not already own one, do not buy one for now: leave Resend sending unset and use automatic discovery and draft preparation only. Test sender domains are for sending to yourself, not to clinics. See [Resend pricing](https://resend.com/pricing) and [domain verification](https://resend.com/changelog/domain-verification-events).

After deployment, open `/api/health`, sign in, and save an active search profile with your target niches and cities. The scheduled daily workflow will rotate through that profile and build the approval queue. Configure Resend and allow the scheduled send workflow only when you have a verified domain at no additional cost; nothing sends without an approval in the app.
