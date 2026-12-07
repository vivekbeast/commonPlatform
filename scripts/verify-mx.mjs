import dns from "node:dns/promises";
import fs from "node:fs";
import path from "node:path";

/**
 * Real DNS MX + SPF lookup script to inspect mail providers for every startup domain in src/data/founders.ts.
 * Zero SMTP spam sent — strictly passive DNS MX & SPF TXT inspection.
 */
dns.setServers(["1.1.1.1", "8.8.8.8"]);

const foundersFile = path.resolve("src/data/founders.ts");
const source = fs.readFileSync(foundersFile, "utf8");
const domainMatches = [...source.matchAll(/domain:\s*"([^"]+)"/g)].map((m) => m[1]);
const domains = [...new Set(domainMatches)];

function classifyProvider(hostsString) {
  const hosts = hostsString.toLowerCase();
  if (hosts.includes("google") || hosts.includes("gmail") || hosts.includes("aspmx")) {
    return "Google Workspace";
  }
  if (hosts.includes("outlook") || hosts.includes("protection.outlook")) {
    return "Microsoft 365";
  }
  if (hosts.includes("cloudflare")) {
    return "Cloudflare / Routing";
  }
  if (hosts.includes("zoho") || hosts.includes("mimecast") || hosts.includes("pphosted")) {
    return "Zoho / Custom";
  }
  return "Zoho / Custom";
}

async function resolveViaDoH(domain, type) {
  const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`, {
    headers: { Accept: "application/dns-json" },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return data.Answer || [];
}

async function inspectDomain(domain) {
  try {
    const mx = await dns.resolveMx(domain);
    const sorted = mx.sort((a, b) => a.priority - b.priority);
    const hosts = sorted.map((r) => r.exchange).join(" ");
    let hasSpf = false;
    try {
      const txt = await dns.resolveTxt(domain);
      hasSpf = txt.flat().some((t) => t.toLowerCase().includes("v=spf1"));
    } catch {
      hasSpf = false;
    }
    return {
      domain,
      provider: classifyProvider(hosts),
      primaryMx: sorted[0]?.exchange ?? "none",
      hasSpf,
    };
  } catch {
    try {
      const mxAns = await resolveViaDoH(domain, "MX");
      const txtAns = await resolveViaDoH(domain, "TXT");
      const hosts = mxAns.map((a) => a.data).join(" ");
      const hasSpf = txtAns.some((a) => String(a.data).toLowerCase().includes("v=spf1"));
      return {
        domain,
        provider: mxAns.length ? classifyProvider(hosts) : "Unresolved",
        primaryMx: mxAns[0]?.data || "none",
        hasSpf,
      };
    } catch (err) {
      return {
        domain,
        provider: "Unresolved",
        primaryMx: err.code || "ERR",
        hasSpf: false,
      };
    }
  }
}

async function main() {
  console.log(`Checking DNS MX + SPF records for ${domains.length} Indian startup domains...\n`);
  const results = await Promise.all(domains.map((d) => inspectDomain(d)));
  console.table(results);
}

main();
