export interface DnsInspectResult {
  domain: string;
  resolved: boolean;
  provider: string;
  primaryMx: string;
  mxRecords: { exchange: string; priority: number }[];
  hasSpf: boolean;
  spfSnippet: string | null;
  hasDmarc: boolean;
  dmarcPolicy: string | null;
  checkedAt: string;
}

function classifyProvider(hostsString: string): string {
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
  return "Zoho / Custom";
}

function parseDmarcPolicy(dmarcRecord: string | null): string | null {
  if (!dmarcRecord) return null;
  const match = dmarcRecord.match(/p=([a-z]+)/i);
  return match ? `p=${match[1].toLowerCase()}` : "Present";
}

async function queryDohAnswers(name: string, type: "MX" | "TXT"): Promise<{ data: string }[]> {
  try {
    const res = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
      {
        headers: { Accept: "application/dns-json" },
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { Answer?: { data?: string }[] };
    return (json.Answer || []).filter((a): a is { data: string } => typeof a.data === "string");
  } catch {
    return [];
  }
}

/**
 * Inspects MX, SPF, and DMARC records via Cloudflare DNS-over-HTTPS (Workers-safe).
 */
export async function inspectDomainDns(domain: string): Promise<DnsInspectResult> {
  const cleanDomain = domain.trim().toLowerCase();
  const [mxAnswers, rootTxtAnswers, dmarcTxtAnswers] = await Promise.all([
    queryDohAnswers(cleanDomain, "MX"),
    queryDohAnswers(cleanDomain, "TXT"),
    queryDohAnswers(`_dmarc.${cleanDomain}`, "TXT"),
  ]);

  const mxRecords = mxAnswers
    .map((ans) => {
      const parts = ans.data.trim().split(/\s+/);
      const priority = Number(parts[0]);
      const exchange = (parts.slice(1).join(" ") || parts[0] || "").replace(/\.$/, "");
      return {
        priority: Number.isFinite(priority) ? priority : 10,
        exchange,
      };
    })
    .filter((r) => Boolean(r.exchange))
    .sort((a, b) => a.priority - b.priority);

  const hosts = mxRecords.map((m) => m.exchange).join(" ");
  const spfRecord =
    rootTxtAnswers.map((a) => a.data.replace(/^"|"$/g, "")).find((t) => t.toLowerCase().includes("v=spf1")) ||
    null;
  const dmarcRecord =
    dmarcTxtAnswers.map((a) => a.data.replace(/^"|"$/g, "")).find((t) => t.toLowerCase().includes("v=dmarc1")) ||
    null;

  return {
    domain: cleanDomain,
    resolved: mxRecords.length > 0,
    provider: mxRecords.length > 0 ? classifyProvider(hosts) : "Unresolved",
    primaryMx: mxRecords[0]?.exchange || "unavailable",
    mxRecords: mxRecords.slice(0, 3),
    hasSpf: Boolean(spfRecord),
    spfSnippet: spfRecord ? spfRecord.slice(0, 120) : null,
    hasDmarc: Boolean(dmarcRecord),
    dmarcPolicy: parseDmarcPolicy(dmarcRecord),
    checkedAt: new Date().toISOString(),
  };
}
