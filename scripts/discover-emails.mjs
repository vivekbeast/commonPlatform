import crypto from "node:crypto";
import dns from "node:dns/promises";
import fs from "node:fs";
import path from "node:path";

/**
 * Zero-API-key batch founder email discovery benchmark across all startups in src/data/founders.ts.
 * Executes DNS DMARC/MX, Ubuntu OpenPGP Keyserver, npm & PyPI maintainers,
 * Gravatar MD5 permutation checks, and multi-page website + Cloudflare XOR decoding.
 */
dns.setServers(["1.1.1.1", "8.8.8.8"]);

const GENERIC_PREFIXES = new Set([
  "hello", "hi", "contact", "support", "help", "info", "team", "careers",
  "jobs", "hr", "sales", "marketing", "press", "media", "legal", "privacy",
  "security", "infosec", "noreply", "no-reply", "donotreply", "admin",
  "developer", "developers", "dev", "engineering", "founder", "founders",
  "billing", "compliance", "grievance", "nodal", "feedback", "connect",
  "office", "partnerships", "partners", "investor", "investors", "api",
  "bot", "notifications", "care", "infra", "android", "ios", "web", "pgsupport",
  "saas", "tech", "reachus", "enterprise", "alliances", "humancapital",
  "talent", "people", "ops", "devops", "trust", "accounts", "orders",
  "shop", "store", "concierge", "service", "events", "community", "news",
  "social", "webmaster", "postmaster", "hostmaster", "abuse", "dmarc",
  "rua", "ruf", "recruiting", "internships", "product", "design", "data",
  "payloadpeople", "vendor_relations",
]);

function splitName(fullName) {
  const cleaned = fullName
    .replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, "")
    .replace(/[^a-zA-Z\s]/g, "")
    .trim()
    .toLowerCase();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  return { first: parts[0] || "", last: parts.length > 1 ? parts[parts.length - 1] : "" };
}

function getPermutations(fullName, domain) {
  const { first, last } = splitName(fullName);
  if (!first) return [];
  const d = domain.toLowerCase();
  const set = new Set([`${first}@${d}`]);
  if (last) {
    set.add(`${first}.${last}@${d}`);
    set.add(`${first[0]}${last}@${d}`);
    set.add(`${first[0]}.${last}@${d}`);
    set.add(`${first}_${last}@${d}`);
  }
  return [...set];
}

function classifyPattern(localPart) {
  const lp = localPart.toLowerCase().trim();
  if (!lp || GENERIC_PREFIXES.has(lp)) return null;
  if (/^[a-z]+\.[a-z]+$/.test(lp)) return lp.split(".")[0].length === 1 ? "f.last@domain" : "first.last@domain";
  if (/^[a-z]+_[a-z]+$/.test(lp)) return "first_last@domain";
  if (/^[a-z]{2,16}$/.test(lp)) return "first@domain";
  return null;
}

function decodeCfHex(hex) {
  try {
    const clean = hex.trim();
    if (clean.length < 6 || clean.length % 2 !== 0) return null;
    const key = parseInt(clean.slice(0, 2), 16);
    let out = "";
    for (let i = 2; i < clean.length; i += 2) {
      out += String.fromCharCode(parseInt(clean.slice(i, i + 2), 16) ^ key);
    }
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out) ? out.toLowerCase() : null;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url, asJson = false, timeoutMs = 3500) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      headers: { "User-Agent": "CommonGround-Batch-Discovery/1.0" },
      signal: c.signal,
    });
    if (!r.ok) return null;
    return asJson ? await r.json() : await r.text();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function checkGravatar(email) {
  const md5 = crypto.createHash("md5").update(email).digest("hex");
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 2500);
  try {
    const r = await fetch(`https://www.gravatar.com/avatar/${md5}?d=404`, {
      method: "HEAD",
      signal: c.signal,
    });
    return r.status === 200;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

function parseFoundersSource() {
  const src = fs.readFileSync(path.resolve("src/data/founders.ts"), "utf8");
  const blocks = src.split(/\n  \{\n/).slice(1);
  return blocks
    .map((b) => {
      const pick = (k) => b.match(new RegExp(`${k}:\\s*"([^"]+)"`))?.[1] || "";
      return {
        id: pick("id"),
        name: pick("name"),
        startupName: pick("startupName"),
        domain: pick("domain"),
        website: pick("website"),
        safeDemoEmail: pick("safeDemoEmail"),
      };
    })
    .filter((x) => x.id && x.domain);
}

async function analyzeDomain(domain, website) {
  const slug = domain.split(".")[0];
  let hasDmarc = false;
  let dmarcPolicy = "none";
  try {
    const resolver = new dns.Resolver();
    resolver.setServers(["1.1.1.1", "8.8.8.8"]);
    const dmarcTxt = await resolver.resolveTxt(`_dmarc.${domain}`);
    const rec = dmarcTxt.flat().find((x) => x.toLowerCase().includes("v=dmarc1"));
    if (rec) {
      hasDmarc = true;
      dmarcPolicy = rec.match(/p=([a-z]+)/i)?.[1] || "present";
    }
  } catch {
    // No DMARC
  }

  const [ksText, npmData, pypiData, sitePages] = await Promise.all([
    fetchWithTimeout(`https://keyserver.ubuntu.com/pks/lookup?op=index&options=mr&search=${encodeURIComponent(domain)}`),
    fetchWithTimeout(`https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(slug)}&size=4`, true),
    fetchWithTimeout(`https://pypi.org/pypi/${encodeURIComponent(slug)}/json`, true),
    Promise.all(
      ["", "/about", "/team", "/contact", "/.well-known/security.txt"].map((p) =>
        fetchWithTimeout(`${website.replace(/\/+$/, "")}${p}`, false, 2600)
      )
    ),
  ]);

  const humanCorpEmails = new Set();
  const sources = [];

  if (ksText) {
    const ksHits = [...new Set([...ksText.matchAll(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)].map((m) => m[0].toLowerCase()).filter((e) => e.endsWith(`@${domain}`)))];
    const ksHuman = ksHits.filter((e) => !GENERIC_PREFIXES.has(e.split("@")[0]));
    if (ksHuman.length > 0) {
      sources.push(`OpenPGP(${ksHuman.length})`);
      ksHuman.forEach((e) => humanCorpEmails.add(e));
    }
  }

  for (const obj of npmData?.objects || []) {
    const people = [...(obj.package?.maintainers || []), ...(obj.package?.publisher ? [obj.package.publisher] : [])];
    for (const p of people) {
      const em = p.email?.toLowerCase();
      if (em && em.endsWith(`@${domain}`) && !GENERIC_PREFIXES.has(em.split("@")[0])) {
        if (!sources.includes("npm")) sources.push("npm");
        humanCorpEmails.add(em);
      }
    }
  }

  const pypiRaw = `${pypiData?.info?.author_email || ""} ${pypiData?.info?.maintainer_email || ""}`;
  for (const m of pypiRaw.matchAll(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)) {
    const em = m[0].toLowerCase();
    if (em.endsWith(`@${domain}`) && !GENERIC_PREFIXES.has(em.split("@")[0])) {
      if (!sources.includes("PyPI")) sources.push("PyPI");
      humanCorpEmails.add(em);
    }
  }

  const cfDecoded = [];
  const siteEmails = [];
  for (const html of sitePages.filter(Boolean)) {
    const cleanedHtml = html.replace(/%20/gi, " ");
    for (const m of cleanedHtml.matchAll(/data-cfemail=["']([0-9a-fA-F]+)["']/gi)) {
      const dec = decodeCfHex(m[1]);
      if (dec) cfDecoded.push(dec);
    }
    for (const m of cleanedHtml.matchAll(/mailto:\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)) {
      siteEmails.push(m[1].trim().toLowerCase());
    }
  }

  if (cfDecoded.length > 0) sources.push(`CloudflareXOR(${[...new Set(cfDecoded)].length})`);
  if (siteEmails.length > 0) sources.push(`SiteMailto(${[...new Set(siteEmails)].length})`);

  const patternVotes = new Map();
  for (const em of humanCorpEmails) {
    const pat = classifyPattern(em.split("@")[0]);
    if (pat) patternVotes.set(pat, (patternVotes.get(pat) || 0) + 1);
  }
  const topPattern = patternVotes.size
    ? [...patternVotes.entries()].sort((a, b) => b[1] - a[1])[0][0]
    : null;

  return {
    domain,
    hasDmarc,
    dmarcPolicy,
    topPattern,
    humanCorpEmails: [...humanCorpEmails].slice(0, 4),
    publicSiteContacts: [...new Set([...cfDecoded, ...siteEmails])].slice(0, 3),
    sources,
  };
}

async function main() {
  const founders = parseFoundersSource();
  const uniqueDomains = [...new Map(founders.map((f) => [f.domain, f.website])).entries()];

  console.log(`Running multi-channel discovery across ${uniqueDomains.length} Indian startups & ${founders.length} founders...\n`);

  const domainReports = [];
  for (let i = 0; i < uniqueDomains.length; i += 6) {
    const batch = uniqueDomains.slice(i, i + 6);
    const res = await Promise.all(batch.map(([d, w]) => analyzeDomain(d, w)));
    domainReports.push(...res);
  }

  const gravatarHits = [];
  for (let i = 0; i < founders.length; i += 8) {
    const batch = founders.slice(i, i + 8);
    await Promise.all(
      batch.map(async (f) => {
        const perms = getPermutations(f.name, f.domain);
        const hits = await Promise.all(perms.map(async (p) => ((await checkGravatar(p)) ? p : null)));
        for (const hit of hits.filter(Boolean)) {
          gravatarHits.push({ founder: f.name, startup: f.startupName, email: hit });
        }
      })
    );
  }

  const dmarcCount = domainReports.filter((r) => r.hasDmarc).length;
  const provenDomains = domainReports.filter((r) => r.topPattern);
  const publicContactDomains = domainReports.filter((r) => r.publicSiteContacts.length > 0);
  const pgpCount = domainReports.filter((r) => r.sources.some((s) => s.startsWith("OpenPGP"))).length;
  const npmCount = domainReports.filter((r) => r.sources.includes("npm")).length;

  console.log("=== DOMAIN PATTERN PROOFS & PUBLIC CLUES ===");
  for (const r of domainReports.filter((x) => x.sources.length > 0)) {
    console.log(
      `${r.domain.padEnd(22)} | pattern=${(r.topPattern || "site-only").padEnd(18)} | DMARC=${r.dmarcPolicy.padEnd(10)} | sources=${r.sources.join(", ")} | sample=${r.humanCorpEmails.join(", ") || r.publicSiteContacts.join(", ")}`
    );
  }

  console.log("\n=== GRAVATAR MD5 EXACT MAILBOX HITS ===");
  console.table(gravatarHits);

  console.log("\n=== SUMMARY ===");
  console.log(`Domains analyzed: ${domainReports.length}`);
  console.log(`DMARC present: ${dmarcCount}/${domainReports.length} (${Math.round((dmarcCount / domainReports.length) * 100)}%)`);
  console.log(`Empirically proven corporate naming pattern (OpenPGP + npm + PyPI + Site): ${provenDomains.length}/${domainReports.length}`);
  console.log(`Public / Cloudflare-XOR decoded contacts on site pages: ${publicContactDomains.length}/${domainReports.length}`);
  console.log(`Ubuntu OpenPGP domain hits: ${pgpCount}, npm maintainer @domain hits: ${npmCount}`);
  console.log(`Gravatar active mailbox hits across 53 founders: ${gravatarHits.length}`);
}

main();
