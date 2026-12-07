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

- **Active and independent.** I dropped companies that had been acquired (Dyte, Zluri, Portkey) or wound down (Toplyne).
- **Small enough that a founder reads email.** Mostly Seed to Series B, roughly 15 to 250 people.
- **Builds real product with engineers at the core.** AI infrastructure, developer tools, payments, B2B SaaS and deep tech, rather than services or agencies.
- **Hires for roles an early-career engineer can fill.** The most common hiring focus in the data is Full-Stack (20 founders), then React, TypeScript and Python.
- **A spread of backgrounds,** so different candidates get different matches: IITs, NITs, BITS, IIMs, Anna University and global universities, and alumni of Google, Freshworks, Zoho, McKinsey and others.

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

1. **Turn job-alert emails into leads.** Connect Gmail read-only, limited to job-board senders. Every startup in a Wellfound, LinkedIn or Glassdoor alert gets added to People with its founders found and ranked. That's a live hiring signal the candidate already receives. The screen and flow are designed; it needs Google's verification for the read-only scope.
2. **A protected inbox for each founder.** Cap how many CommonGround emails one founder can receive per week across all users, and send the slots to the best-matched candidates. Founders get fewer, better emails, so they keep reading them. That's what makes cold email keep working at scale.
3. **Let founders opt in.** Startups claim their profile, state what they're hiring for, and choose their inbox. Discovery cost drops to $0 and accuracy to near 100%. This fits Proofr's direction of verified, proof-based hiring.
4. **Lead with proof of work, not a CV.** Help the candidate make something small and specific for that startup: a 60-second Loom of a bug or onboarding fix, or a short teardown of their product. Founders reply to useful work far more than to résumés.
5. **Learn from replies.** The Tracker already records Replied and Meeting outcomes. Use them to re-weight the ranking, for example if shared-college matches turn out to get fewer replies than stack matches.
6. **Grow the dataset with evidence.** Add HR and hiring-manager contacts alongside founders, a reviewed contribution flow, and a suppression list that every user's sends respect.
