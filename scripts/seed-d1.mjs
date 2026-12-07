import fs from "node:fs";
import path from "node:path";

/**
 * Generates SQL seed inserts for Cloudflare D1 (`commonground-v2`) from src/data/founders.ts.
 * Populates normalized `companies`, `people`, and `contact_points` tables.
 */
function sqlEscape(val) {
  return String(val ?? "").replace(/'/g, "''");
}

function parseFounders() {
  const src = fs.readFileSync(path.resolve("src/data/founders.ts"), "utf8");
  const blocks = src.split(/\n  \{\n/).slice(1);
  return blocks
    .map((b) => {
      const pick = (k) => b.match(new RegExp(`${k}:\\s*"([^"]+)"`))?.[1] || "";
      const pickArr = (k) => {
        const raw = b.match(new RegExp(`${k}:\\s*\\[([\\s\\S]*?)\\]`))?.[1] || "";
        return [...raw.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      };
      return {
        id: pick("id"),
        name: pick("name"),
        role: pick("role"),
        startupId: pick("startupId"),
        startupName: pick("startupName"),
        domain: pick("domain"),
        website: pick("website"),
        city: pick("city"),
        stage: pick("stage"),
        sector: pick("sector"),
        teamSizeEstimate: pick("teamSizeEstimate"),
        oneLiner: pick("oneLiner"),
        whyWorkHere: pick("whyWorkHere"),
        recentMilestone: pick("recentMilestone"),
        hiringFocus: pickArr("hiringFocus"),
        education: pickArr("education"),
        normalizedSchools: pickArr("normalizedSchools"),
        pastCompanies: pickArr("pastCompanies"),
        skillsAndDomains: pickArr("skillsAndDomains"),
        bio: pick("bio"),
        inferredEmailPattern: pick("inferredEmailPattern"),
        safeDemoEmail: pick("safeDemoEmail"),
        mxProvider: pick("mxProvider"),
        emailConfidence: pick("emailConfidence"),
        verificationMethod: pick("verificationMethod"),
        sourceUrl: pick("sourceUrl"),
        sourceNote: pick("sourceNote"),
      };
    })
    .filter((x) => x.id && x.domain);
}

const founders = parseFounders();
const now = new Date().toISOString();
const statements = [];
const seenCompanies = new Set();

for (const f of founders) {
  if (!seenCompanies.has(f.startupId)) {
    seenCompanies.add(f.startupId);
    statements.push(
      `INSERT OR IGNORE INTO companies (id, name, domain, website, cin, mca_status, stage, sector, city, team_size_estimate, one_liner, why_work_here, recent_milestone, hiring_focus_json, source_channel, created_at) VALUES ('${sqlEscape(f.startupId)}', '${sqlEscape(f.startupName)}', '${sqlEscape(f.domain)}', '${sqlEscape(f.website)}', NULL, 'Official Domain Active', '${sqlEscape(f.stage)}', '${sqlEscape(f.sector)}', '${sqlEscape(f.city)}', '${sqlEscape(f.teamSizeEstimate)}', '${sqlEscape(f.oneLiner)}', '${sqlEscape(f.whyWorkHere)}', '${sqlEscape(f.recentMilestone)}', '${sqlEscape(JSON.stringify(f.hiringFocus))}', 'curated', '${now}');`
    );

    statements.push(
      `INSERT INTO contact_points (id, person_id, founder_id, startup_name, company_domain, category, name, title, email, confidence_status, source_label, source_url, verified_at) VALUES ('cp-${sqlEscape(f.startupId)}-careers', '${sqlEscape(f.id)}', '${sqlEscape(f.id)}', '${sqlEscape(f.startupName)}', '${sqlEscape(f.domain)}', 'Careers / Contact', '${sqlEscape(f.startupName)} Hiring Desk', 'Careers & Recruiting', 'careers@${sqlEscape(f.domain)}', 'Domain Valid', '${sqlEscape(f.domain)} corporate hiring channel', '${sqlEscape(f.website)}', '${now}') ON CONFLICT(id) DO UPDATE SET founder_id = excluded.founder_id, startup_name = excluded.startup_name;`
    );
  }

  const linkedInUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${f.name} ${f.startupName}`)}`;
  statements.push(
    `INSERT OR IGNORE INTO people (id, company_id, name, role, category, linkedin_search_url, education_json, past_companies_json, skills_json, bio, is_custom, created_at) VALUES ('${sqlEscape(f.id)}', '${sqlEscape(f.startupId)}', '${sqlEscape(f.name)}', '${sqlEscape(f.role)}', 'Founder', '${sqlEscape(linkedInUrl)}', '${sqlEscape(JSON.stringify(f.education))}', '${sqlEscape(JSON.stringify(f.pastCompanies))}', '${sqlEscape(JSON.stringify(f.skillsAndDomains))}', '${sqlEscape(f.bio)}', 0, '${now}');`
  );

  const noteLower = f.sourceNote.toLowerCase();
  const status = noteLower.includes("gravatar")
    ? "Gravatar"
    : noteLower.includes("npm") || noteLower.includes("openpgp") || noteLower.includes("pypi")
      ? "Pattern Proven"
      : f.emailConfidence.includes("Catch-All")
        ? "Catch-All"
        : "Inferred";

  statements.push(
    `INSERT INTO contact_points (id, person_id, founder_id, startup_name, company_domain, category, name, title, email, confidence_status, source_label, source_url, verified_at) VALUES ('cp-${sqlEscape(f.id)}-founder', '${sqlEscape(f.id)}', '${sqlEscape(f.id)}', '${sqlEscape(f.startupName)}', '${sqlEscape(f.domain)}', 'Founder', '${sqlEscape(f.name)}', '${sqlEscape(f.role)}', '${sqlEscape(f.safeDemoEmail)}', '${status}', '${sqlEscape(f.sourceNote)}', '${sqlEscape(f.sourceUrl)}', '${now}') ON CONFLICT(id) DO UPDATE SET founder_id = excluded.founder_id, startup_name = excluded.startup_name;`
  );

  statements.push(
    `INSERT INTO founders (id, name, role, startup_id, startup_name, domain, website, city, stage, sector, team_size_estimate, one_liner, why_work_here, recent_milestone, hiring_focus_json, education_json, normalized_schools_json, past_companies_json, skills_json, bio, inferred_email_pattern, safe_demo_email, mx_provider, email_confidence, verification_method, source_url, source_note, is_custom, source_channel, mca_status, owner_user_id, created_at) VALUES ('${sqlEscape(f.id)}', '${sqlEscape(f.name)}', '${sqlEscape(f.role)}', '${sqlEscape(f.startupId)}', '${sqlEscape(f.startupName)}', '${sqlEscape(f.domain)}', '${sqlEscape(f.website)}', '${sqlEscape(f.city)}', '${sqlEscape(f.stage)}', '${sqlEscape(f.sector)}', '${sqlEscape(f.teamSizeEstimate)}', '${sqlEscape(f.oneLiner)}', '${sqlEscape(f.whyWorkHere)}', '${sqlEscape(f.recentMilestone)}', '${sqlEscape(JSON.stringify(f.hiringFocus))}', '${sqlEscape(JSON.stringify(f.education))}', '${sqlEscape(JSON.stringify(f.normalizedSchools))}', '${sqlEscape(JSON.stringify(f.pastCompanies))}', '${sqlEscape(JSON.stringify(f.skillsAndDomains))}', '${sqlEscape(f.bio)}', '${sqlEscape(f.inferredEmailPattern)}', '${sqlEscape(f.safeDemoEmail)}', '${sqlEscape(f.mxProvider)}', '${sqlEscape(f.emailConfidence)}', '${sqlEscape(f.verificationMethod)}', '${sqlEscape(f.sourceUrl)}', '${sqlEscape(f.sourceNote)}', 0, 'curated', 'Indian Private Limited / LLP Pool', 'system', '${now}') ON CONFLICT(id) DO UPDATE SET inferred_email_pattern = excluded.inferred_email_pattern, safe_demo_email = excluded.safe_demo_email, verification_method = excluded.verification_method, source_note = excluded.source_note WHERE founders.is_custom = 0;`
  );
}

fs.mkdirSync(path.resolve("data"), { recursive: true });
fs.writeFileSync(path.resolve("data/seed-d1.sql"), statements.join("\n"), "utf8");
console.log(`Generated ${statements.length} D1 SQL statements for ${seenCompanies.size} startups & ${founders.length} founders -> data/seed-d1.sql`);
