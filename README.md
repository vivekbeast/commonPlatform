# CommonGround

**Cold emails to Indian startup founders, built on what you actually share with them.**

Upload your resume. CommonGround finds the founders at 46 Indian startups you have something real in common with (a college, a past company, your tech stack, the kind of product you build), ranks them, and writes each one a short, honest email you can review, test and schedule.

| | |
| --- | --- |
| 🌐 **Live app** | https://commonground-app.vivektarnallya.workers.dev |
| 🎬 **Demo video** (2½ min) | [docs/assets/demo.mp4](docs/assets/demo.mp4) |
| 📄 **Methodology** | [docs/METHODOLOGY.md](docs/METHODOLOGY.md) (the nine-section write-up) |

![CommonGround walkthrough](docs/assets/demo.gif)

---

## The application

| Step | What you do | What happens |
| --- | --- | --- |
| **1. Upload** | Drop a PDF resume or paste text | College, employers, skills and projects are extracted. You confirm or fix them; emails only ever use what's on this screen. |
| **2. Choose** | Pick a role, sectors and cities | These shape the ranking and the ask in each email. |
| **3. People** | Browse 53 founders, ranked for you | Every row says *why* it's relevant: same college, hiring for your role, uses your stack. |
| **4. Profile** | Click anyone | Experience, education, the score out of 100 with a reason for every point, and an honest label for how sure we are of their email. |
| **5. Messages** | Write one draft per founder | Three structures, "where each line comes from", optional AI rewrite, portfolio link or CV. |
| **6. Test and schedule** | Send yourself a test, then schedule | Safe mode: copies go to **your** inbox only. Sends are spread across days in founder-friendly hours. |
| **7. Track** | Move people along a board | Tested, Sent, Replied, Meeting, No reply. Notes and CSV export. |

<table>
<tr>
<td width="50%"><img src="docs/assets/screenshots/02-extracted-facts.png" alt="Facts extracted from the resume"><br><sub><b>Resume to facts.</b> You confirm what the emails may use.</sub></td>
<td width="50%"><img src="docs/assets/screenshots/04-people-ranked.png" alt="Founders ranked by fit"><br><sub><b>Ranked founders.</b> Every row says why it's relevant.</sub></td>
</tr>
<tr>
<td><img src="docs/assets/screenshots/06-score-breakdown.png" alt="Score breakdown"><br><sub><b>Score out of 100.</b> Six factors, each with a reason.</sub></td>
<td><img src="docs/assets/screenshots/07-email-draft.png" alt="Email draft"><br><sub><b>Grounded draft.</b> Built only from shared facts; masked email with an honest label.</sub></td>
</tr>
<tr>
<td><img src="docs/assets/screenshots/09-schedule.png" alt="Scheduling"><br><sub><b>Schedule.</b> Spread across days, inside your chosen hours.</sub></td>
<td><img src="docs/assets/screenshots/11-tracker.png" alt="Tracker"><br><sub><b>Track.</b> From tested to meeting, with CSV export.</sub></td>
</tr>
</table>

---

## How it works

Short answers here; the full reasoning, numbers and trade-offs are in the [methodology](docs/METHODOLOGY.md).

### 1. Startup database

**46 Indian startups, 53 founders, all real and hand-curated** from public sources: company About and Team pages, the YC directory, investor portfolios, funding announcements and GitHub organisations. No LinkedIn scraping, no bought lists.

- **Sectors:** Fintech 14, AI & Agents 10, B2B SaaS 9, DevTools & Infra 7, Consumer & Health 3, DeepTech & Climate 3
- **Stages:** Seed 4, Series A 14, Series B 18, Series C 5, Growth 5
- **Cities:** Bengaluru 37, Mumbai 4, Chennai 4, Gurugram 1

**Chosen as places I'd want to work:**

- **Active and independent.** Dyte, Zluri and Portkey were dropped after being acquired, and Toplyne after shutting down.
- **Small enough that founders read email.** 36 of the 46 are Seed to Series B.
- **Engineering-led product companies.**
- **Hiring for roles an early-career engineer can fill.**

Every startup carries a one-line "why I'd work here" note in the data.

Each record has the startup's one-liner, stage, team size and hiring focus, the founder's education, past companies and skills, and a source note. The data is in [`src/data/founders.ts`](src/data/founders.ts) and seeded into the D1 database.

### 2. Founder email discovery

A **waterfall, cheapest step first**:

1. Find the founder's name on the company's own site, YC or funding news, and confirm the company with MCA records.
2. Look for an address the company **published itself**: team, contact or press pages, `security.txt`.
3. Generate the 6 common formats (`first@`, `first.last@`, `flast@` …). Use the company's own format first when it has published other staff addresses.
4. Check each guess against the mail server with self-hosted **Reacher**, and stop at the first hit.
5. Only for founders still unresolved, or on "catch-all" domains, use a paid finder (Hunter or Prospeo) that charges only when it finds an address.

**Deliberately not used:** emails from GitHub commit metadata, fake product sign-ups, Gravatar lookups as "proof", LinkedIn scraping or leaked data.

In the app, founder emails are **masked** in the list (`k••••@composio.dev`) and revealed one at a time, only inside a draft you generate.

### 3. Email verification

Every address goes through **syntax, then MX record, then a mailbox check (SMTP handshake, no email sent), then catch-all detection**. Each result is stored in D1 with its method and date.

- **On Cloudflare:** syntax and MX checks run in the Worker using DNS-over-HTTPS.
- **Mailbox check:** Workers can't open port 25, so this goes to a small [Reacher](infra/reacher) server over HTTPS with a secret header. ZeroBounce or Hunter can be used instead.
- **Re-checks:** a cron job re-checks 5 founders every 5 minutes (new ones, or results older than 30 days), and "Verify mailbox" on a profile runs one on demand.

**Honest labels.** The UI shows *Verified* / *Catch-all* / *Bounces* only after a mailbox check. Otherwise it says *Seen in public*, *Format confirmed* or *Best guess*. Today no verifier is connected, so **no address is shown as verified**.

### 4. Cost analysis (per 1,000 founder emails)

| Item | Cost |
| --- | --- |
| Names and published addresses (scripted, public pages) | $0 |
| Format guesses and mailbox checks on self-hosted Reacher (up to 6,000 checks) | $5 to $10 (one month of a small server with port 25 open) |
| Paid finder for about 40% unresolved or catch-all (about $0.025 per address found) | $6 to $10 |
| Second, independent check on every address kept (Reoon, $11.90 per 10k) | about $1.20 |
| **Total** | **about $15 to $20 per 1,000 (1.5 to 2¢ per founder)** |

A first one-off batch needs about $70 in cash, because of minimum plan sizes. Human spot-checks (about 1 minute per founder, about 17 hours) are the biggest real cost. **Running the app itself costs $0** on Cloudflare's free tier, and Workers Paid starts at $5 a month for 10M requests.

### 5. Matching logic

Each founder gets a **score out of 100**, and every point comes with a sentence saying where it came from:

| Factor | Points | Example |
| --- | ---: | --- |
| Role fit | 25 | "Composio's stated hiring focus includes SDK Engineering, which fits a full-stack role." |
| Stack fit | 25 | "You know TypeScript, Node.js, Python, AI Agents; Composio works with these." (7 points per skill) |
| Shared background | 20 | Same college 20, same past company 18, same IIT/NIT/IIM/BITS system 10 |
| Interest | 15 | A sector you picked (8) plus project-to-product text similarity (up to 7) |
| Stage fit | 10 | Small early-stage teams score higher for students and early-career candidates |
| Location | 5 | Your preferred city |

The same shared facts drive the email. Drafts are built **only** from your confirmed facts, the shared commonalities and the startup's one-liner, and "Where each line comes from" shows the fact behind every sentence. Code: [`src/lib/matching-engine.ts`](src/lib/matching-engine.ts), [`src/lib/email-generator.ts`](src/lib/email-generator.ts).

### 6. AI transparency

| Where | Model | Guardrail |
| --- | --- | --- |
| Resume extraction | Llama 3.3 70B (falls back to 3.1 8B) on Cloudflare Workers AI | Any value not found in the resume text is dropped. A rule-based parser runs first and is the fallback. |
| "Rewrite with AI" (optional) | Llama 3.1 8B on Workers AI | Rejected and replaced by the original if it adds any name or number not in the facts. |

**Parsing, ranking and drafting are deterministic code, and work with no AI and no API key.** Built with Claude Code (Anthropic) as the coding assistant. All product decisions, data and claims were reviewed by me.

### 7. Architecture

```mermaid
flowchart LR
  U[Browser] --> A["commonground-app<br/>Cloudflare Worker<br/>Next.js pages + API"]
  A --> D[(D1 database)]
  A --> K[(KV: rate limits)]
  A --> AI[Workers AI: Llama]
  A --> R[Resend: test email to you]
  A --> V[Reacher server: mailbox check]
  C["commonground-web<br/>cron every 5 min + queue"] --> D
  C --> V
```

- **Frontend and API:** Next.js 15 (App Router), React 19, TypeScript and Tailwind, built with vinext (Vite) to run on Cloudflare Workers.
- **Database:** Cloudflare D1 (SQLite) for users, profiles, founders, drafts, schedule and verification results. Locally it's Node's built-in `node:sqlite`, so there's nothing to install.
- **Background:** a second Worker runs every 5 minutes to send due scheduled test copies and re-check emails. Each row is claimed before sending, so nothing double-sends.
- **Security:**
  - PBKDF2 password hashing.
  - Sessions use a random token in an HttpOnly `__Host-` cookie; only its hash is stored, with a 7-day idle / 30-day max lifetime.
  - Origin checks on writes, plus CSP and HSTS headers.
  - Rate limits on login, drafts and verification.

### 8. Scalability

- **More users:** Workers scale automatically worldwide with no servers. Each user's data is keyed by user ID, and expensive work (verification, scheduled sends) already runs in the background through a cron job and queue. Next steps: Workers Paid, then D1 read replicas, then splitting databases by region.
- **More startups:** scoring is pure in-memory code, fast for thousands of founders. For 100k+, pre-filter in SQL (city, sector, stage), keep project similarity in a vector index (Cloudflare Vectorize), and cache each user's ranking in KV.
- **More data:** the discovery and verification waterfall runs as queued jobs with per-domain rate limits, and new contacts go to a review queue before they're used. Results are re-verified on a schedule, and a suppression list is respected by every user's sends.
- **Protecting founders at scale:** cap how many CommonGround emails one founder receives per week across all users, so the channel stays worth reading.

### What's next: beyond the product

Cold email to founders only works while founders keep reading it. The plan, in four tiers (full detail in [section 9 of the methodology](docs/METHODOLOGY.md#9-beyond-the-product-what-id-do-as-the-founder)):

| Tier | Ideas |
| --- | --- |
| **1. Protect the founder's inbox** | A weekly cap on emails per founder across all users, with slots going to the best matches. One-click platform-wide opt-out. Exactly one follow-up, then stop. |
| **2. Fresher hiring signals** | Job-alert emails forwarded to CommonGround become leads, with no Gmail permission needed. Live roles from careers-page feeds (Greenhouse, Lever, Ashby). New startups from funding news and accelerator batches, checked against MCA records. |
| **3. Emails worth replying to** | A proof-of-work kit: a 60-second bug-fix Loom, a one-page teardown, or a first open-source contribution. A LinkedIn/X version when the email is uncertain. Sending from the candidate's own mailbox. |
| **4. The founder hands over the inbox** | Sector roundtables, teardown reports, a founder spotlight newsletter, warm intros from alumni and ex-employees, and founders claiming their profile to state open roles and their real inbox. |
| **Learning loop** | Re-weight the ranking from Replied and Meeting outcomes, with a cap so "shared college" can't push other candidates down. North-star metric: meetings per 100 emails. |

---

## Run locally

```bash
npm install
npm run dev          # http://localhost:3000
```

Needs Node 22+. **No API keys required:** data is stored in `data/commonground.db` using Node's built-in SQLite.

Optional settings go in `.env.local` (see [`.env.example`](.env.example)):

| Variable | Turns on |
| --- | --- |
| `RESEND_API_KEY`, `RESEND_FROM` | Real test emails to your own inbox. Without it, the app says nothing was sent and opens the draft in Gmail or your mail app. |
| `SESSION_SECRET` | Signs the Google sign-in state cookie (required on Cloudflare) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | "Continue with Google" |
| `REACHER_URL` + `REACHER_API_KEY` (or `ZEROBOUNCE_API_KEY` / `HUNTER_API_KEY`) | Mailbox verification |

## Deploy (Cloudflare, free tier)

```bash
npm run build:vinext
npm run deploy:vinext
npx wrangler secret put SESSION_SECRET --config dist/server/wrangler.json
npx wrangler secret put RESEND_API_KEY --config dist/server/wrangler.json   # optional
cd cloudflare/app-worker && npx wrangler deploy                             # cron worker
```

Database tables are in [`cloudflare/migrations/`](cloudflare/migrations). To run the mailbox verifier, follow [`infra/reacher`](infra/reacher). It's a one-command setup on any small Ubuntu server that allows outbound port 25.

## Project layout

```text
src/app/            pages and API routes (auth, parse-cv, people, draft, send-test, schedule, verify-email…)
src/components/     UI: onboarding, people table, profile panel, messages, calendar, tracker
src/lib/            cv-extractor, matching-engine, email-generator, email-verification, scheduler, sessions
src/data/           the founder dataset (founders.ts) and the verification snapshot
cloudflare/         cron worker, job-alert email worker, D1 migrations
infra/reacher/      self-hosted mailbox verifier (Docker + Caddy)
scripts/            seeding, MX checks, email verification, exploratory discovery
docs/               methodology, screenshots, demo video
```

## Safety and known limitations

- **No real founder is ever emailed.** The brief forbids it. There's no "send to founder" action, and test sends go only to the signed-in user's address and are refused for any startup domain.
- **No address is verified yet.** The verification snapshot is MX-only (53 unknown, 0 mailbox-verified) until a Reacher server or verifier key is connected.
- **The live app has no `RESEND_API_KEY` yet,** so "Send me a test" hands the draft to Gmail or your mail app instead.
- **"Hiring focus" comes from the dataset, not live job posts.** Job-alert import is designed but marked *coming soon*.
