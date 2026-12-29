# Fieldnote — Lead Outreach Workspace

A private outreach workspace for one freelance developer. Fieldnote finds small businesses around the world, studies their public websites, writes a personal email for each one, and sends it after you approve it. Businesses without an email but with a mobile number go to a WhatsApp list that you message yourself. Replies come back into the app with a suggested answer.

It runs on free services only: Render (hosting), MongoDB Atlas M0 (database), Resend free plan (email), OpenStreetMap (business search), and UptimeRobot (keeps the server awake).

Live app: `https://myleadapp.onrender.com`, also at `https://myfieldnote.pages.dev` for networks that can't reach Render (see [Airtel and other blocked networks](#airtel-and-other-blocked-networks)). Sample homepages for prospects are built in the separate Studio app (see [Sample homepages](#sample-homepages-studio)).

## How it works

Everything below runs by itself once the app is deployed. The only step that needs you is approving drafts (and messaging WhatsApp leads by hand).

| When | What happens |
| --- | --- |
| Weekdays from 7am Lagos time | The daily run searches OpenStreetMap in cities around the world and your saved search profiles, checks each business's website, scores it, and writes drafts. |
| Every 3 hours until 7pm | Extra search rounds top up the approval queue when it runs low. |
| Every 5 minutes | The send check. If an approved email is due, it sends one, then waits a random gap before the next. |
| Each recipient's morning | Emails go out during working hours in the business's own time zone, not Lagos time. |
| When someone replies | Resend receives the reply, Fieldnote attaches it to the lead, stops follow-ups, and emails you an alert. A reply asking to be removed puts the address and the business domain on the suppression list; a plain no marks the lead not interested. |
| 4 and 9 business days after an email | If follow-ups are on and there is no reply, a shorter follow-up draft is added to the approval queue. |
| Daily | Leads with no email and no usable WhatsApp number for 10 days are removed, and their place is remembered so they are not found again. |
| Each morning | A summary email to `OWNER_NOTIFY_EMAIL` with what was found, sent, and replied. |

The scheduler lives inside the app (`src/instrumentation.ts` → `src/lib/automation/scheduler.ts`). It starts when the production server starts. Set `INTERNAL_SCHEDULER=off` to turn it off.

### Pages

- **Overview** — setup checklist, pipeline counts, today's sending status, and next steps.
- **Find leads** — search a niche in a city yourself, edit niches, save search profiles, and manage exclusions.
- **Leads** — every business found, with evidence, score, contact details, and status.
- **Approval queue** — drafts waiting for you. Edit, approve, reject, or skip. Nothing is sent without approval.
- **WhatsApp** — leads with a mobile number but no email. Each has a ready-made personal message. Mark progress: opened, messaged, followed up, replied, agreed, declined, no response, or not on WhatsApp.
- **Replies** — email replies with your original email, their reply, and a suggested answer that opens in your mail app. WhatsApp replies are listed too: paste their message to get a suggested answer. Each card has a **Make a sample** link to Studio.
- **Sent** — delivery status for every email.
- **Suppression** — emails and domains that must never be contacted.
- **Settings** — sender profile, outreach rule, send window and daily cap, reply-to address, follow-ups, and pause/resume sending.

### How drafts are written

For each business, Fieldnote reads the public website (respecting `robots.txt`) and records findings: missing online booking, a broken security certificate, slow pages, and so on.

- **Only true findings.** Booking, reservations, ordering, quotes and sign-in are detected from links, buttons, embedded tools (Square, Booksy, Fresha, OpenTable, Resy, Uber Eats and many more) and the site's structured data, not only its visible text (`src/lib/enrichment/features.ts`). A site that can't be read properly is never said to lack anything. Fine dining and steakhouses are never pitched online ordering.
- **No generic emails.** A business with nothing specific and true to point out gets no email at all.
- **Personal and varied.** Each email quotes a line from the business's own website (its tagline or a heading, `src/lib/enrichment/highlights.ts`), explains why the finding matters for that type of business, and asks rather than accuses ("Did I miss it?"). Greetings, openers, offers and closing lines vary per business, so no two emails share a skeleton.
- **Checked before sending.** Drafts researched before the detector was fixed are re-checked against the live website before they are sent, and once a day while waiting for approval. If the finding no longer holds, the draft is withdrawn and the lead is drafted again (`src/lib/drafts/recheck.ts`).

First emails are 60–130 words including the signature and footer; follow-ups are shorter. The default writer is built in, so no AI service is needed. Gemini can write drafts instead if `AI_PROVIDER=gemini` is set; the built-in writer is used whenever Gemini is busy or breaks a rule.

Emails are sent as simple HTML cards with a plain-text copy, an unsubscribe link, and your postal address.

### Safety rules

- Only addresses published on the business's own website or listing are used. Addresses are never guessed.
- The **outreach rule** in Settings decides which published addresses can be emailed: only those with recorded consent, only generic business inboxes (`info@`, `hello@` …), or all published addresses. The current setting is all published addresses.
- Every address gets format, mail-route, and disposable-domain checks before drafting. These checks cannot prove the mailbox exists.
- Suppressed emails and domains are blocked at draft, approval, and send time.
- Sending pauses by itself after a spam complaint, after 3 bounces while fewer than 25 emails have been sent, or when bounces exceed 4% of the last 100 sends. Resume it in Settings once the cause is fixed.
- New accounts warm up at 10, 20, 35, then 50 emails a day before the daily cap in Settings applies. Each step lasts 7 days, or only 4 when that step went well: at least two full days of emails sent, under 2% bounced, and no spam complaints.
- Keep the daily cap at 90 or below. The Resend free plan allows 100 emails a day, and reply alerts and the morning summary count toward it.

## Sample homepages (Studio)

Sample homepages are built in the portfolio app (`emmanuelfaniyi`), not in Fieldnote. Open **Studio → Samples** at `https://emmanuelfaniyi.vercel.app/studio/samples`:

1. Choose **From their website** and paste the URL, or **They don't have a website** and fill in the name, type, city, and contacts. The **Make a sample** links in Fieldnote fill these in for you.
2. Studio reads the public site (or uses the details), then builds a draft page with their logo, colours, photos, and contacts.
3. Edit the text, preview it, and publish. The page is live at `https://emmanuelfaniyi.vercel.app/samples/<name>`.
4. Copy the ready-made message and send the link to the business.

Drafts are only visible to you while signed in.

## Run locally

1. Install Node.js 20.19 or later.
2. Install packages: `npm install`.
3. Copy `.env.example` to `.env.local` and fill in the values (see [Environment variables](#environment-variables)).
4. Allow your IP address in MongoDB Atlas **Network Access**.
5. Start the app with `npm run dev` and open `http://localhost:3000`.
6. Set the owner password with `npm run owner:password`. It asks for the password twice, then stores only a bcrypt hash in MongoDB (`owner_credentials`). Use the same database as Render. Passwords must be 12–72 bytes.

The scheduler does not run in development. Use the buttons in the app, or call the protected endpoints:

```sh
curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/daily
curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/send
```

Checks: `npx eslint`, `npx tsc --noEmit`, and `npm run build`.

## Environment variables

Keep real values in `.env.local` (ignored by git) or the Render dashboard. Never commit them.

| Variable | Needed for | Notes |
| --- | --- | --- |
| `MONGODB_URI` | Everything | Atlas connection string. |
| `SESSION_SECRET` | Sign-in | 32+ random characters. |
| `APP_BASE_URL` | Links in emails | Public HTTPS URL, no trailing slash. |
| `CRON_SECRET` | `/api/cron/*` endpoints | 32+ random characters. |
| `RESEND_API_KEY` | Sending | From Resend. |
| `RESEND_FROM_EMAIL` | Sending | An address on your verified Resend domain, ideally with your name (for example `Emmanuel <emmanuel@yourdomain>`). |
| `RESEND_WEBHOOK_SECRET` | Delivery events and replies | Signing secret of the Resend webhook. |
| `REPLY_TO_EMAIL` | Replies | Fallback only; set the reply-to address in Settings. |
| `OWNER_NOTIFY_EMAIL` | Morning summary and reply alerts | Your own inbox. |
| `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` | Optional AI drafting | `template` (default, free) or `gemini` (free tier). Leave `AI_MODEL` empty for Gemini. |
| `OSM_NOMINATIM_URL`, `OSM_PHOTON_URL`, `OSM_OVERPASS_URL` | Optional | Override public map servers. The app already chooses a regional Overpass server for each search; `OSM_OVERPASS_URL` is only a last fallback. |
| `INTERNAL_SCHEDULER` | Optional | Set to `off` to stop the built-in scheduler. |

Generate a secret with:

```sh
node -p "require('node:crypto').randomBytes(48).toString('base64')"
```

## Deploy on Render (free)

1. Create a **Web Service** from the GitHub repository and choose the **Free** instance.
2. Build command `npm ci && npm run build`, start command `npm start`, health check path `/api/health`, Node 20.19 or later.
3. Add the environment variables above.
4. In MongoDB Atlas **Network Access**, add the outbound IP ranges shown in Render's **Connect → Outbound** panel.
5. Run `npm run owner:password` locally against the same database.

Don't add a payment method, a paid instance, Render Cron, or dedicated IPs. Without a payment method, Render suspends the service instead of charging when the free allowance runs out.

### Keep the server awake

Render's free instance sleeps after 15 minutes without traffic, which would also stop the scheduler. Create a free UptimeRobot HTTP monitor for `https://<your-app>/api/health` every 5 minutes. One always-on service uses about 720–744 of Render's 750 free monthly hours, so don't add a second free service in the same workspace.

### Resend: sending, delivery events, and replies

1. Verify a domain you already own in Resend and copy its DNS records exactly. Keep a single SPF record per hostname.
2. Set `RESEND_FROM_EMAIL` to an address on that domain.
3. Turn on receiving in Resend and use the receiving address it gives you (for example `replies@<id>.resend.app`) as the reply-to address in **Settings**.
4. Create one webhook at `https://<your-app>/api/webhooks/resend` with these events: `email.sent`, `email.delivered`, `email.bounced`, `email.complained`, `email.failed`, and `email.received`.
5. Copy the webhook signing secret into `RESEND_WEBHOOK_SECRET`.

Resend's free plan allows 3,000 emails a month and 100 a day. If you don't own a domain, leave sending unset: Fieldnote still finds leads, writes drafts, and fills the WhatsApp list.

### Airtel and other blocked networks

Some networks, including Airtel Nigeria, cannot reach the addresses that `*.onrender.com` and `*.vercel.app` names point to, so those links time out. Other Render and Vercel addresses work, and so does Cloudflare.

- **Fieldnote:** `cloudflare/fieldnote-proxy` is a free Cloudflare Pages project (`myfieldnote`, on the faniyie9 Cloudflare account) that serves the app at `https://myfieldnote.pages.dev` and fetches each request from Render. `site/_worker.js` handles every request. To change and redeploy it, run `npx wrangler@4 pages deploy --branch main` from that folder (signed in with `npx wrangler@4 login`). The free plan allows 100,000 forwarded requests a day.
- **Custom domains:** point them with an A record, not a CNAME to `*.onrender.com`. Use `216.24.57.1` for Render and `216.198.79.1` for Vercel.

### GitHub Actions (backup only)

`.github/workflows/daily-preparation.yml` and `send-approved.yml` call the same protected endpoints. They are not needed while the built-in scheduler runs, because GitHub often delays or skips free scheduled runs. Leave them disabled, or use **Run workflow** in the Actions tab to start a run by hand. They need the repository secrets `FIELDNOTE_APP_BASE_URL` and `FIELDNOTE_CRON_SECRET`.

## OpenStreetMap terms

Business search uses public OpenStreetMap data, which needs no API key. Each search is small and the app spreads searches across regional Overpass servers. World cities carry their own coordinates, so Nominatim is used only for saved searches, and its results are cached. OSM data is under the ODbL; keep the attribution link shown in the app. See the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/), [Overpass fair-use guidance](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html), and [OpenStreetMap copyright](https://www.openstreetmap.org/copyright).

Free-tier limits and terms change. Check them before relying on a service.
