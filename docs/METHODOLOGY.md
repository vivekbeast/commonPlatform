# CommonGround: Methodology

- **Live app:** [commonground-app.vivektarnallya.workers.dev](https://commonground-app.vivektarnallya.workers.dev)
- **Code:** [github.com/vivekbeast/commonPlatform](https://github.com/vivekbeast/commonPlatform)
- **Demo video (2½ min):** [demo.mp4](https://github.com/vivekbeast/commonPlatform/blob/main/docs/assets/demo.mp4)

---

## 1. Approach

**The problem.** Applying to startups through job boards means competing with hundreds of applicants for a post a founder may never read. A short, specific email to the founder works better, but only if it says something real. Generic AI cold emails read as spam because they invent flattering claims.

**The idea.** Start from what the candidate and the founder actually share: the same college, a past employer, the same tech stack, a product the candidate has built in the founder's space. Rank founders by that overlap, and write each email only from those shared facts.

**What I built.** A working web app, live on Cloudflare, that takes a candidate from resume to scheduled, personalised emails in about two minutes:

1. **Upload** a resume (PDF or pasted text). The app extracts college, employers, skills and projects. The candidate confirms or edits them; nothing else is used in an email.
2. **Choose** the role they want, plus sectors and cities.
3. **See 53 founders at 46 Indian startups ranked** by fit, each with a plain-English reason ("You both studied at IIT Bombay", "Composio's hiring focus includes SDK Engineering").
4. **Open a profile** with the founder's background, the score breakdown, and an honest label for how sure we are of their email.
5. **Write** one draft per founder, in one of three structures, with "where each line comes from" and an optional AI rewrite that is rejected if it adds any name or number that isn't in the facts.
6. **Send a test to themselves, schedule, and track** replies on a board.

![Founders ranked for a demo candidate, each with the reason they are relevant](assets/screenshots/04-people-ranked.png)

**Priorities, in order.** It had to work end to end on the live URL. It had to be honest, with no invented facts in emails and no "verified" label on a guessed address. And it had to be cheap: the whole stack runs on Cloudflare's free tier and needs no paid API key.

**Safety.** The brief forbids emailing real founders, so the app has no "send to founder" action. Test copies only go to the signed-in user's own address and are refused for any startup domain in the database.

---

## 2. Data sourcing

**What's in the database:** 46 Indian startups and 53 founders or co-founders. Each record has the company's one-liner, sector, stage, city and team size, its stated hiring focus, and the founder's education, past companies, skills, bio and a source note.

| Sector | Startups | | Stage | Startups | | City | Startups |
| --- | ---: | --- | --- | ---: | --- | --- | ---: |
| Fintech | 14 | | Seed | 4 | | Bengaluru | 37 |
| AI & Agents | 10 | | Series A | 14 | | Mumbai | 4 |
| B2B SaaS | 9 | | Series B | 18 | | Chennai | 4 |
| DevTools & Infra | 7 | | Series C | 5 | | Gurugram | 1 |
| Consumer & Health | 3 | | Growth | 5 | | | |
| DeepTech & Climate | 3 | | | | | | |

Examples: Sarvam AI, Composio, TrueFoundry, Dodo Payments, Rocketlane, Sprinto, Appsmith, Hasura, 100ms, Pixxel, Agnikul Cosmos, Ultrahuman, Cashfree Payments, DevRev.

**Where the data came from.** Only public, first-party or reputable sources:

- the company's own website (About, Team, Careers and Contact pages)
- the Y Combinator public company directory and accelerator or investor portfolio pages
- funding announcements and press coverage
- public GitHub organisation pages and founder interviews
- government programme announcements (for example, IndiaAI Mission selections)

I did not scrape LinkedIn or any login-gated site, and did not use purchased or leaked lists.

**How I chose them: would I want to work there?**

- **Active and independent.** Strong companies were dropped once they stopped being independent startups: Dyte (acquired by Cloudflare), Zluri (acquired by Infotech), Portkey (acquired by Palo Alto Networks) and Toplyne (shut down in 2024).
- **Small enough that a founder reads email.** 36 of the 46 are Seed to Series B, and 41 have an estimated team of under about 250 people. A few larger, later-stage companies (Cashfree Payments, DevRev, Khatabook, Leap Finance, Fi Money) are included for candidates who want more structure.
- **Builds real product with engineers at the core.** AI infrastructure, developer tools, payments, B2B SaaS and deep tech, rather than services or agencies.
- **Hires for roles an early-career engineer can fill.** The most common hiring focus in the data is Full-Stack (20 founders), then React, TypeScript and Python.
- **A spread of backgrounds,** so different candidates get different matches: IITs, NITs, BITS, IIMs, Anna University and global universities, and alumni of Google, Freshworks, Zoho, McKinsey and others.

**Every startup has a written "why I'd work here" note** in the dataset (the `whyWorkHere` field), and every founder has a source link. A few examples:

- **Composio:** a developer-first AI infrastructure startup with Series A funding and open-source traction.
- **Appsmith:** a global open-source community (35k+ GitHub stars) built out of India.
- **Pixxel:** hyperspectral satellites and geospatial AI, built in Bengaluru.
- **Sprinto:** capital-efficient repeat founders building a global SaaS company.
- **Dodo Payments:** a fast-moving seed-stage team solving billing, taxes and payouts for indie hackers and SaaS startups.

**Known bias:** 37 of the 46 startups are in Bengaluru. That reflects where Indian product startups cluster, but more cities are the first thing to add.

---

## 3. Email-finding method

**What the app does today.** For each founder, the dataset stores a candidate address built from the company's likely email format (for example `first@company.com`), the format itself, the domain's mail provider and a source note. In the people list the address is masked (`k••••@composio.dev`). The full address is only shown inside a draft the user generates.

**The pipeline I would run for 1,000+ founders: a waterfall, cheapest step first.**

| Step | What it does | Cost |
| --- | --- | --- |
| 1. Find the person | Founder names and roles from company team pages, YC and accelerator directories and funding news. Confirm the company is legally real and active with MCA director data (via Tofler or ZaubaCorp). | Free (scripted), plus a short human check |
| 2. Look for a published address | Scan the company's own pages: team, contact, press, `security.txt`, privacy policy, Play Store developer contact. An address the company published is the best possible source. | Free |
| 3. Guess the format | Generate the 6 common formats: `first@`, `first.last@`, `firstlast@`, `flast@`, `f.last@`, `first_last@`. If the company has published other staff addresses, use their format first. | Free |
| 4. Check each guess | Ask the domain's mail server whether the mailbox exists (an SMTP handshake, with no email sent) using self-hosted [Reacher](https://github.com/reacherhq/check-if-email-exists). Stop at the first address that's accepted. | A $5 to $10/month server |
| 5. Paid fallback | Only for founders still unresolved, or whose domain accepts every address ("catch-all"), ask a finder API such as Hunter or Prospeo. Both charge only when they return an address. | About $0.025 per address found |
| 6. Label and review | Store every address with where it came from, the method and the date. A person spot-checks before anything is used. | Human time |

**India-specific sources.** US-centric databases (Crunchbase, Apollo) under-cover early Indian startups, so the pipeline leans on local ground truth:

- **MCA filings (via Tofler or ZaubaCorp).** Every Indian company's directors are filed with the Ministry of Corporate Affairs. That confirms who is actually a current director, and flags founders who have resigned. Passive or nominee directors are ignored. MCA gives names and company identity (CIN, DIN), not emails.
- **Cohort and portfolio rosters.** YC (India filter), Antler India, Peak XV Surge, Accel Atoms, 100X.VC, Blume Ventures and Startup India (DPIIT) list companies and often their founders. This is the best way to find new seed-stage startups.
- **Funding news.** Inc42, Entrackr and YourStory publish who raised what each week. A startup that just raised is usually hiring.

**Catch-all domains.** Some mail servers accept every address during the SMTP check, so a guess can't be confirmed. These are labelled **Risky / Catch-all**, never "Verified". The next step is either a checker built for catch-all domains (for example BounceBan) or skipping email for that founder: the app would offer a 300-character version of the message for a LinkedIn connection note or an X DM instead. Bulk-sending to unconfirmed catch-all addresses would hurt the candidate's own email reputation.

**If one paid provider's coverage is too low,** chain two or three in order (for example Hunter, then Prospeo, then Findymail), each charging only when it finds an address. Only founders the previous provider missed move to the next one.

**What I deliberately left out**, even though each would raise the hit rate:

- **Email addresses from GitHub commit metadata.** They are often personal or out of date, and using them for outreach goes against what developers expect when they publish code.
- **Signing up to a product with a fake account to capture the founder's welcome email.** That's deceptive.
- **Gravatar or "does this account exist" lookups treated as proof.** They don't show that a mailbox is in use, or that its owner welcomes contact.
- **LinkedIn scraping, leaked databases and private WHOIS data.**

The repository's exploratory script ([`scripts/discover-emails.mjs`](../scripts/discover-emails.mjs)) tested some public-signal ideas on the seeded names. It only prints leads for a person to review and writes nothing to the database.

**The best channel is the one the founder chooses.** At scale, I'd add ways for founders to hand over the inbox they actually read: an opt-in founder profile, a short "who's hiring" form, or a reply to something useful the candidate made (see section 9).

---

## 4. Matching and personalisation

**Scoring: 100 points across six factors.** Every point comes with a sentence that says where it came from, and the same facts drive the email.

| Factor | Max | How it's scored |
| --- | ---: | --- |
| **Role fit** | 25 | Does the startup's stated hiring focus cover the role the candidate wants? 25 if two or more focus areas match, 18 if one does, 8 if only the product domain matches. |
| **Stack fit** | 25 | Candidate skills that appear in what the startup builds or hires for, 7 points each, up to 25. |
| **Shared background** | 20 | Same college (20), same past employer (18), or the same institution system such as IIT, NIT, IIM or BITS (10). |
| **Interest** | 15 | A sector the candidate picked (8), plus text similarity between the candidate's projects and the startup's product (up to 7). |
| **Stage fit** | 10 | Students and early-career candidates score higher with small, early-stage teams. |
| **Location** | 5 | The candidate's preferred city. |

Two details make it robust:

- **Precise school matching.** College names are normalised, and "IIIT" is never read as "IIT".
- **Synonym-aware project similarity.** It recognises, for example, that *UPI reconciliation* is close to *payments*, and *agents* to *LLM*.

Shared background is deliberately one factor, not the whole score: for a startup hire, "they hire for my role and use my stack" matters more than a shared college.

**Example** (demo candidate, final-year CS at IIT Bombay, ex-Freshworks intern, full-stack): Karan Vaidya of Composio ranks first with 92. Stack fit is 25/25 (TypeScript, Node.js, Python, AI Agents), shared background 20/20 (both IIT Bombay), interest 15/15 (AI & Agents is one of the candidate's picks, and their agent project is close to what Composio builds), role fit 18/25 (SDK Engineering), stage 9/10 and location 5/5.

![Score breakdown for one founder: six factors, each with a reason](assets/screenshots/06-score-breakdown.png)

**Personalisation.**

- **Facts first.** Emails are built only from three things: what the candidate confirmed on the review screen, the shared facts behind the score, and the startup's one-liner.
- **Three structures.** *Standard*, *Connection first* (lead with the shared college or employer) and *Product first* (lead with what they build). Each runs about 100 words, with one clear ask for a 15-minute call.
- **Shows its sources.** "Where each line comes from" maps each sentence back to the fact behind it.
- **Catches spam signals.** Drafts over about 140 words, or with clichés like "I hope this email finds you well", get flagged.
- **Optional AI rewrite (Llama 3.1 8B).** The result is checked automatically. If it introduces any name or number that isn't in the facts, it's thrown away and the original stays.
- **Portfolio link or CV.** The candidate chooses which to include. The CV PDF stays in their own browser.

![A draft with "where each line comes from": every sentence mapped to the fact behind it](assets/screenshots/08-line-sources.png)

---

## 5. Tools and AI used

**Inside the product** (all on Cloudflare Workers AI's free daily allowance, and all optional):

| Where | Model | What it does | Guardrail |
| --- | --- | --- | --- |
| Resume extraction | Llama 3.3 70B (falls back to Llama 3.1 8B) | Fills in what the rule-based parser misses: unfamiliar college or company names, all skills, clean project names | Every value must appear in the resume text, or it's dropped. The rule-based parser always runs first and is the fallback. |
| "Rewrite with AI" | Llama 3.1 8B | Rewrites a draft in a more natural voice | Rejected if it adds any name or number not in the facts. The user is told to read it before sending. |

The core flow (parsing, ranking, drafting) is deterministic code and works with **no AI and no API key**.

**Other services:**

- **DNS-over-HTTPS** for mail-server lookups.
- **Reacher** (open source, MIT) for mailbox checks.
- **Resend** for test emails, optional.

**Used to build it:** Claude Code (Anthropic's Claude) as the coding assistant, plus an AI chat assistant to analyse the brief at the start. Every product decision, data choice and claim in this document was reviewed by me.

---

## 6. Tech stack and architecture

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Motion | Fast to build, one codebase for pages and API routes |
| Hosting | Cloudflare Workers, built with vinext (Vite) | Runs at the edge; generous free tier; no servers to manage |
| Database | Cloudflare D1 (SQLite), with Node's built-in `node:sqlite` locally | Relational and free; the same SQL runs locally and in production |
| Cache and rate limits | Cloudflare KV | Sliding-window rate limits on login, drafts and verification |
| Background work | A second Worker with a cron job (every 5 minutes) and a Queue | Sends due scheduled test emails; re-checks founder emails in small batches |
| AI | Cloudflare Workers AI (Llama 3.3 70B, Llama 3.1 8B) | Free daily allowance; nothing leaves Cloudflare |
| Mailbox checks | Reacher on a small server, behind HTTPS (Caddy) and a secret header | Workers can't open port 25, so this one piece lives on a server |

**How a request flows:**

```text
Browser ──> commonground-app (Worker: pages + API) ──> D1 (users, profiles, founders, drafts, schedule)
                    │                                  └─> KV (rate limits)
                    ├─> Workers AI (resume extraction, optional rewrite)
                    ├─> Resend (test email to the user's own inbox)
                    └─> Reacher server (mailbox check, optional)

commonground-web (Worker, cron every 5 min) ──> D1: send due test copies, re-check 5 founders' emails
```

**Security:**

- **Passwords** are hashed with PBKDF2-SHA256 (100,000 iterations, random salt). Google sign-in is supported.
- **Sessions** use a random 256-bit token in an HttpOnly, `__Host-` cookie. Only the token's SHA-256 hash is stored, and sessions expire after 7 days idle or 30 days total. "Log out everywhere" is supported.
- **Requests and headers.** Cross-site writes are blocked by an Origin check, and every response sends CSP, HSTS and X-Frame-Options headers.
- **Founder emails** are masked in the list and revealed one at a time, only inside a draft the user asked for.
- **Data isolation.** Each user's data is separated by user ID.

---

## 7. Costs

**Running the app today: $0.** It runs on Cloudflare's free tier: Workers 100k requests a day; D1 5 GB, 5M rows read and 100k written a day; Workers AI 10k neurons a day. That's enough for this sample and a few hundred users a day. Beyond that, Workers Paid starts at **$5 a month** and includes 10 million requests.

**Finding and verifying 1,000 founder emails** (vendor prices checked December 2026):

| Item | How much is used | Cost |
| --- | --- | --- |
| Founder names and published addresses (steps 1 and 2) | Scripted from public pages | $0 |
| Format guesses and mailbox checks with self-hosted Reacher (steps 3 and 4) | Up to 6 checks per founder, so at most 6,000 checks | $5 to $10 for one month of a small server with port 25 open (OVHcloud, Kamatera or similar) |
| Paid finder for unresolved and catch-all founders (step 5) | Assume about 40% of founders, so about 400 lookups, charged only when found | About $6 to $10 at about $0.025 per found email (Prospeo or Hunter, $49 for 2,000 credits) |
| A second, independent check on every address kept | 1,000 checks | About $1.20 (Reoon, $11.90 per 10,000; unknown results aren't charged) |
| **Marginal cost per 1,000 founders** | | **About $15 to $20** (about 1.5 to 2 cents per founder) |
| Cash needed for a first one-off batch (minimum plan sizes) | One month of server, one month of finder plan, one verifier pack | About $70 |
| Human spot-check | About 1 minute per founder | About 17 hours (the biggest real cost) |

**Comparison.** Sending all 1,000 founders straight to Hunter would cost one Starter month: $49 for 2,000 credits, at 1 credit per email found and 0.5 per verification. That's simpler, but its coverage of early-stage Indian startups is weaker, and catch-all domains still come back as "unknown".

**How the main strategies compare** (per 1,000 founders, same prices):

| Strategy | Cost | Strength | Weakness |
| --- | --- | --- | --- |
| Format guesses + self-hosted Reacher | About $5 to $10 (one server-month) | Cheapest at scale; no per-check fee | Can't confirm catch-all domains; someone has to run the server |
| Format guesses + bulk verifier (Reoon) | About $12 (6,000 checks fit in one $11.90 pack) | No server to maintain | Same catch-all blind spot; addresses in unusual formats are missed |
| One finder API (Hunter Starter) | $49 (1,000 finds + 1,000 checks = 1,500 of 2,000 credits) | Fastest to build | Weaker coverage of early-stage Indian startups; you pay the plan even if many come back empty |
| **Hybrid waterfall (the plan above)** | **About $15 to $20** | Free steps first; paid lookups only for the hard cases | More moving parts |
| Founder-led inbound (section 9) | Mostly time | The founder hands over the inbox they actually read, with context | Low volume; slow to build |

**Hit rate.** I have not measured it yet, so I don't quote one. The next step is a 100-founder pilot that reports each outcome separately: published, mailbox-verified, catch-all, paid-finder and not found.

---

## 8. Limitations and trade-offs

- **The sample is small and curated.** Hand-picking 46 startups gave quality and context (a one-liner, a hiring focus and a source for each), at the cost of breadth. 37 of the 46 are in Bengaluru.
- **No founder mailbox is verified yet.** The checked-in verification snapshot covers 53 addresses: all are MX-only and "unknown", and none is mailbox-verified. The Reacher setup is in the repository but not deployed, and no paid verifier key is set. The app says so: until a mailbox check runs, an address is labelled "Best guess" or "Format confirmed", never "Verified".
- **Test emails need a mail key.** Without `RESEND_API_KEY`, "Send me a test" tells the user nothing was sent and opens the draft in Gmail or their mail app instead. The live app has no key set yet.
- **"Hiring focus" is from the dataset, not live job posts.** Live openings would come from job-alert import (designed, not yet live) or careers pages.
- **The rule-based resume parser can miss things** on unusual layouts. AI extraction helps on Cloudflare, and the user can always fix the extracted facts.
- **Templates over free-form AI.** I chose deterministic, fact-grounded templates over fully AI-written emails. They are less varied, but they never invent a claim. The AI rewrite is optional and checked.
- **Edge runtime constraints.** Workers can't open SMTP connections, so mailbox checks need a separate small server.

---

## 9. Beyond the product: what I'd do as the founder

**The core risk.** Cold email to founders only works while founders keep reading it. If CommonGround succeeds, thousands of candidates email the same 500 founders, those inboxes fill up, and the channel dies. So my plan is in four tiers:

1. Protect the founder's inbox.
2. Get fresher hiring signals.
3. Make each email worth replying to.
4. Get founders to hand over the inbox they actually read.

A learning loop then ties the four together.

### Tier 1: Protect the founder's inbox (this keeps the whole product working)

**1. A weekly "inbox budget" per founder.**

- **What it is:** a cap on how many CommonGround emails one founder can receive per week, across all users. For example, 5 a week.
- **How it works:** each week the slots go to the best-matched candidates, by score and draft quality (no spam warnings, under 120 words, at least one shared fact). Everyone else gets "this founder's inbox is full this week", plus the next-best founder at a similar startup, or the company's careers channel.
- **Why it matters:** founders get fewer, better emails, so they keep reading. Candidates are told up front, instead of sending into a void.
- **Effort:** small. The scheduler already "claims" each send before it goes out. Add a per-founder weekly counter in D1 and check it at claim time.

**2. One-click, platform-wide opt-out.**

- **What it is:** every email that goes out through CommonGround carries a "Don't send me CommonGround emails" link.
- **How it works:** one click adds the founder to the suppression list, which every user's sends respect. The D1 table for it already exists.
- **What to watch:** an opt-out rate creeping up is the earliest warning that quality is slipping.

**3. Follow-up etiquette built in.**

- **What it is:** exactly one polite follow-up, then stop.
- **How it works:** the Calendar already shows a follow-up 4 days after an email is marked Sent. No sequences and no "bumping this to the top of your inbox".
- **Why it matters:** this is what founders say they hate most about cold outreach.

### Tier 2: Fresher hiring signals (who is hiring this week, not last year)

**4. Job-alert emails become leads, without the hard Google approval.**

- **What it is:** candidates already get dozens of Wellfound, LinkedIn and Glassdoor alerts a week. Every startup in those alerts should show up in People, with founders found and ranked.
- **The cheap way to build it:** the candidate sets one Gmail filter that auto-forwards job-alert senders to a personal address such as `alerts+<id>@commonground…`. Cloudflare Email Routing hands each email to the email Worker, which is already written, and the Worker extracts the companies. It also has to answer Gmail's one-time "confirm this forwarding address" email. It's free and needs no Gmail permission.
- **The harder way:** connecting Gmail read-only directly uses a "restricted" scope. Google requires an app review and a yearly third-party security assessment for that, so it's the later step.

**5. Live job posts from careers pages.**

- **What it is:** replace the dataset's "hiring focus" with real open roles.
- **How it works:** many startups use applicant-tracking systems with public job-board feeds (Greenhouse, Lever, Ashby). Poll those once a day, and fall back to reading the careers page.
- **What changes:** "Hiring focus: Full-Stack" becomes "3 open roles, posted this week".

**6. New startups from funding and cohort feeds.**

- **What it is:** a steady stream of newly funded and newly launched startups.
- **How it works:** pull Inc42, Entrackr and YourStory funding news, plus YC, Antler India, Peak XV Surge and 100X.VC batches. Confirm each with MCA records, then add it to a review queue before it goes live.
- **Why it matters:** a startup that just raised money is usually hiring, which makes it the best possible lead.

### Tier 3: Make each email worth replying to

**7. A proof-of-work kit.** Founders reply to useful work far more than to CVs, so the app helps the candidate make one small thing for that specific startup:

- **A 60-second Loom.** Use their product for 10 minutes with your real account, find one bug or onboarding snag, and record the fix.
- **A one-page teardown.** Three screenshots, three suggested improvements.
- **An open-source contribution.** Several startups in the dataset have public repositories (Appsmith, Hasura and Composio, for example). The app links their "good first issue" list. A merged pull request is the strongest possible intro.

The draft then opens with the artifact ("I recorded a 60-second fix for your sign-up flow: [link]"). **To measure:** compare reply rates with and without an artifact.

**8. A fallback channel when the email is uncertain.**

- **When:** the email is labelled Catch-all or Best guess.
- **What:** the app writes a 300-character version for a LinkedIn connection note or an X DM. It uses the same facts and the same shared commonality.
- **Why:** it protects the candidate's own email reputation.

**9. Send from the candidate's own mailbox.**

- **What:** connect Gmail or Outlook so emails go out from the candidate's own address.
- **Why:** replies land where they actually read. Deliverability rests on their own address's reputation, and spreading sends across days (already built) keeps volume natural.

### Tier 4: Get the founder to hand over the inbox they actually read

A guessed `first@company.in` is often technically valid but buried under vendor spam. These plays flip it around: the founder gives their real email, with context and with consent.

**10. Sector roundtables.**

- **What:** a monthly 45-minute online session, such as "AI dev tools: seed founders × final-year builders", run on Luma (free for free events).
- **How it gets the inbox:** founders register with the inbox they read and what they're hiring for. The best-matched candidates are invited.
- **Later:** small in-person meetups in Bengaluru and Mumbai.

**11. Teardown reports.**

- **What:** publish something genuinely useful, for example "Onboarding teardown of 25 Indian AI startups", written by candidates on the platform.
- **How it gets the inbox:** each featured startup is offered its private, detailed breakdown, and the founder chooses where to receive it.
- **Bonus:** candidates get public proof of their work at the same time.

**12. A founder spotlight newsletter.**

- **What:** short interviews with early-stage founders about engineering and hiring lessons.
- **How it gets the inbox:** being featured is an invitation founders accept, which brings their direct email, a 15-minute conversation and a current hiring signal.

**13. Warm intros and referral chains.**

- **Warm intros:** users can opt in as connectors, for example an alumnus of the founder's college or an ex-employee of the startup. A candidate can then use "ask for an intro" instead of writing cold.
- **Referral chains:** after a meeting, the Tracker prompts the candidate to ask that founder for two introductions to peers from their accelerator batch.
- **Communities:** partner with SaaSBoomi, The Product Folks and college coding clubs to reach both sides.

**14. Founders claim their profile.**

- **How claiming works:** a founder signs in with a magic link sent to their company-domain address. That proves who they are and confirms the mailbox in one step.
- **What they control:** their open roles, preferred inbox, weekly budget, and a "not hiring right now" pause.
- **What they get:** a free weekly shortlist of best-matched candidates, with proof of work attached.

At that point discovery costs nothing and accuracy is near 100%. This is where CommonGround meets Proofr's direction: a two-sided, proof-based hiring network rather than a cold-email tool.

### The learning loop

**15. Re-weight the ranking from real outcomes.**

- **What:** the Tracker already records Replied and Meeting. Once a few hundred outcomes are in, fit a simple model that predicts a reply from the six factor scores, and use it to adjust the weights.
- **Until then:** keep the hand-set weights, so early noise can't skew them.
- **Guardrail:** cap how much "shared college" can count, so candidates from less-known colleges aren't pushed down. Background should open doors, not close them.
- **A/B testing:** compare the three email structures, and show each user their own numbers (for example, "your Product-first emails get twice the replies").

**What I'd track:**

- **North-star metric:** meetings booked per 100 emails sent.
- **Health metrics:** each founder's reply rate, the opt-out rate, and the share of emails that include proof of work.

**What I'd build first (90 days):**

| When | Build | Why first |
| --- | --- | --- |
| Month 1 | Inbox budget, platform-wide opt-out, follow-up limit, LinkedIn/X fallback, forwarded job alerts | Small builds that protect the channel; most of the plumbing already exists |
| Month 2 | Founder profile claiming, careers-page and funding feeds, proof-of-work kit | Fresher data and better emails |
| Month 3 | First roundtable and teardown report, re-weighting once outcomes exist | Inbound plays need content and an audience; re-weighting needs data |
