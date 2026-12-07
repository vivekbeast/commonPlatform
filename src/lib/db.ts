import { FOUNDERS_DB } from "@/data/founders";
import { CfD1Database, getCloudflareBindings } from "@/lib/cf-env";
import {
  AuditLogEntry,
  AuthenticatedUser,
  CompanyContactPoint,
  ContactConfidenceStatus,
  ContributorReputation,
  ContributorSubmission,
  DatabaseMeta,
  FounderProfile,
  OpportunitySignal,
  OutreachRecord,
  SuppressionEntry,
  UserBackground,
} from "@/types/outreach";

export type { DatabaseMeta };

interface StoredUserRecord {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  role: "member" | "moderator";
  authProvider: "password" | "google" | "cloudflare-access";
  googleSub?: string;
  avatarUrl?: string;
  createdAt: string;
}

interface SqliteStatement {
  run: (...params: unknown[]) => { changes?: number };
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Record<string, unknown>[];
}

interface SqliteDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
}

export interface SqlExecutor {
  engine: DatabaseMeta["engine"];
  dbLabel: string;
  isD1: boolean;
  run: (sql: string, ...params: unknown[]) => Promise<{ changes: number }>;
  get: <T = Record<string, unknown>>(sql: string, ...params: unknown[]) => Promise<T | null>;
  all: <T = Record<string, unknown>>(sql: string, ...params: unknown[]) => Promise<T[]>;
}

interface JsonStorePayload {
  users: StoredUserRecord[];
  customFounders: FounderProfile[];
  candidateProfiles: Record<string, UserBackground>;
  outreachRecords: (OutreachRecord & { userId?: string })[];
  opportunities: (OpportunitySignal & { userId?: string })[];
  contactPoints: CompanyContactPoint[];
  contributions: ContributorSubmission[];
  suppressionList: SuppressionEntry[];
  auditLogs: AuditLogEntry[];
}

interface GlobalLocalStore {
  engine: DatabaseMeta["engine"];
  dbPath: string;
  db: SqliteDatabase | null;
  jsonStore: JsonStorePayload | null;
}

declare global {
  var __commonGroundStoreV4: GlobalLocalStore | undefined;
  var __commonGroundD1SeedChecked: boolean | undefined;
}

function getBuiltinNodeModule<T>(id: string): T | null {
  try {
    const getBuiltin = (process as unknown as {
      getBuiltinModule?: (moduleId: string) => unknown;
    }).getBuiltinModule;
    if (typeof getBuiltin !== "function") return null;
    return (getBuiltin(id) as T) || null;
  } catch {
    return null;
  }
}

function parseJsonArray(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function deriveContactConfidence(f: FounderProfile): ContactConfidenceStatus {
  const note = f.sourceNote.toLowerCase();
  if (note.includes("gravatar")) return "Gravatar";
  if (note.includes("npm") || note.includes("openpgp") || note.includes("pypi")) {
    return "Pattern Proven";
  }
  if (f.emailConfidence.includes("Catch-All")) return "Catch-All";
  return "Inferred";
}

function rowToFounder(row: Record<string, unknown>): FounderProfile {
  return {
    id: String(row.id),
    name: String(row.name),
    role: String(row.role),
    startupId: String(row.startup_id),
    startupName: String(row.startup_name),
    domain: String(row.domain),
    website: String(row.website),
    city: String(row.city),
    stage: row.stage as FounderProfile["stage"],
    sector: row.sector as FounderProfile["sector"],
    teamSizeEstimate: String(row.team_size_estimate),
    oneLiner: String(row.one_liner),
    whyWorkHere: String(row.why_work_here),
    recentMilestone: String(row.recent_milestone),
    hiringFocus: parseJsonArray(row.hiring_focus_json),
    education: parseJsonArray(row.education_json),
    normalizedSchools: parseJsonArray(row.normalized_schools_json),
    pastCompanies: parseJsonArray(row.past_companies_json),
    skillsAndDomains: parseJsonArray(row.skills_json),
    bio: String(row.bio),
    inferredEmailPattern: String(row.inferred_email_pattern),
    safeDemoEmail: String(row.safe_demo_email),
    mxProvider: row.mx_provider as FounderProfile["mxProvider"],
    emailConfidence: row.email_confidence as FounderProfile["emailConfidence"],
    verificationMethod: row.verification_method as FounderProfile["verificationMethod"],
    sourceUrl: String(row.source_url),
    sourceNote: String(row.source_note),
    isCustom: Number(row.is_custom || 0) === 1,
    ownerUserId: row.owner_user_id ? String(row.owner_user_id) : "system",
    sourceChannel: (row.source_channel as FounderProfile["sourceChannel"]) || "curated",
    mcaStatus: row.mca_status ? String(row.mca_status) : undefined,
  };
}

function rowToOutreach(row: Record<string, unknown>): OutreachRecord {
  return {
    id: String(row.id),
    founderId: String(row.founder_id),
    founderName: String(row.founder_name),
    founderRole: String(row.founder_role),
    startupName: String(row.startup_name),
    domain: String(row.domain),
    safeTargetEmail: String(row.safe_target_email),
    testRecipientEmail: String(row.test_recipient_email),
    subject: String(row.subject),
    body: String(row.body),
    matchScore: Number(row.match_score || 0),
    reasons: parseJsonArray(row.reasons_json),
    status: row.status as OutreachRecord["status"],
    sentAt: String(row.sent_at),
    updatedAt: String(row.updated_at),
    deliveryMode: row.delivery_mode as OutreachRecord["deliveryMode"],
    previewUrl: row.preview_url ? String(row.preview_url) : undefined,
    notes: String(row.notes || ""),
  };
}

function rowToOpportunity(row: Record<string, unknown>): OpportunitySignal {
  return {
    id: String(row.id),
    source: row.source as OpportunitySignal["source"],
    companyName: String(row.company_name),
    domain: String(row.domain),
    jobTitle: String(row.job_title),
    location: String(row.location),
    opportunityUrl: String(row.opportunity_url),
    classification: row.classification as OpportunitySignal["classification"],
    matchedFounderId:
      row.matched_founder_id || row.matched_person_id
        ? String(row.matched_founder_id || row.matched_person_id)
        : undefined,
    receivedAt: String(row.received_at),
    createdAt: String(row.created_at),
  };
}

function rowToContactPoint(row: Record<string, unknown>): CompanyContactPoint {
  const resolvedDomain = String(row.domain || row.company_domain || "");
  return {
    id: String(row.id),
    founderId: String(row.founder_id || row.person_id || ""),
    startupName: String(row.startup_name || resolvedDomain),
    domain: resolvedDomain,
    name: String(row.name),
    title: String(row.title),
    category: row.category as CompanyContactPoint["category"],
    email: String(row.email),
    confidenceStatus: row.confidence_status as CompanyContactPoint["confidenceStatus"],
    sourceLabel: String(row.source_label),
    sourceUrl: String(row.source_url),
    verifiedAt: String(row.verified_at),
  };
}

function rowToContribution(row: Record<string, unknown>): ContributorSubmission {
  return {
    id: String(row.id),
    contributorEmail: String(row.contributor_email),
    startupName: String(row.startup_name),
    domain: String(row.domain),
    founderName: String(row.founder_name),
    founderRole: String(row.founder_role),
    contactCategory: row.contact_category as ContributorSubmission["contactCategory"],
    contactEmail: String(row.contact_email),
    evidenceUrl: String(row.evidence_url),
    cinNumber: row.cin_number ? String(row.cin_number) : undefined,
    status: row.status as ContributorSubmission["status"],
    validationNotes: String(row.validation_notes),
    createdAt: String(row.created_at),
  };
}

function buildSeedContactPoints(): CompanyContactPoint[] {
  const now = new Date().toISOString();
  const points: CompanyContactPoint[] = [];
  const seenDomains = new Set<string>();

  for (const f of FOUNDERS_DB) {
    points.push({
      id: `cp-${f.id}-founder`,
      founderId: f.id,
      startupName: f.startupName,
      domain: f.domain,
      name: f.name,
      title: f.role,
      category: "Founder",
      email: f.safeDemoEmail,
      confidenceStatus: deriveContactConfidence(f),
      sourceLabel: f.sourceNote,
      sourceUrl: f.sourceUrl,
      verifiedAt: now,
    });

    if (!seenDomains.has(f.domain)) {
      seenDomains.add(f.domain);
      points.push({
        id: `cp-${f.startupId}-careers`,
        founderId: f.id,
        startupName: f.startupName,
        domain: f.domain,
        name: `${f.startupName} Hiring Desk`,
        title: "Careers & Recruiting",
        category: "Careers / Contact",
        email: `careers@${f.domain}`,
        confidenceStatus: "Domain Valid",
        sourceLabel: `${f.domain} corporate hiring channel`,
        sourceUrl: `${f.website.replace(/\/+$/, "")}/careers`,
        verifiedAt: now,
      });
    }
  }
  return points;
}

function createD1Executor(d1: CfD1Database): SqlExecutor {
  return {
    engine: "cloudflare-d1",
    dbLabel: "Cloudflare D1 (commonground-v2 · APAC)",
    isD1: true,
    async run(sql, ...params) {
      const res = await d1.prepare(sql).bind(...params).run();
      return { changes: Number(res?.meta?.changes ?? 0) };
    },
    async get<T>(sql: string, ...params: unknown[]) {
      return await d1.prepare(sql).bind(...params).first<T>();
    },
    async all<T>(sql: string, ...params: unknown[]) {
      const res = await d1.prepare(sql).bind(...params).all<T>();
      return res?.results ?? [];
    },
  };
}

function ensureLocalColumn(db: SqliteDatabase, table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => String(c.name) === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function seedFoundersIntoSqlite(db: SqliteDatabase): void {
  const insertStmt = db.prepare(`
    INSERT INTO founders (
      id, name, role, startup_id, startup_name, domain, website, city, stage, sector,
      team_size_estimate, one_liner, why_work_here, recent_milestone,
      hiring_focus_json, education_json, normalized_schools_json,
      past_companies_json, skills_json, bio,
      inferred_email_pattern, safe_demo_email, mx_provider,
      email_confidence, verification_method, source_url, source_note,
      is_custom, source_channel, mca_status, owner_user_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      inferred_email_pattern = excluded.inferred_email_pattern,
      safe_demo_email = excluded.safe_demo_email,
      verification_method = excluded.verification_method,
      source_note = excluded.source_note
    WHERE founders.is_custom = 0
  `);

  const insertContactStmt = db.prepare(`
    INSERT INTO contact_points (
      id, founder_id, startup_name, domain, name, title, category, email,
      confidence_status, source_label, source_url, verified_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      confidence_status = excluded.confidence_status,
      source_label = excluded.source_label
  `);

  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    for (const f of FOUNDERS_DB) {
      insertStmt.run(
        f.id, f.name, f.role, f.startupId, f.startupName, f.domain, f.website, f.city, f.stage, f.sector,
        f.teamSizeEstimate, f.oneLiner, f.whyWorkHere, f.recentMilestone,
        JSON.stringify(f.hiringFocus), JSON.stringify(f.education), JSON.stringify(f.normalizedSchools),
        JSON.stringify(f.pastCompanies), JSON.stringify(f.skillsAndDomains), f.bio,
        f.inferredEmailPattern, f.safeDemoEmail, f.mxProvider, f.emailConfidence,
        f.verificationMethod, f.sourceUrl, f.sourceNote, 0, "curated",
        "Indian Private Limited / LLP Pool", "system", now
      );
    }
    for (const cp of buildSeedContactPoints()) {
      insertContactStmt.run(
        cp.id, cp.founderId, cp.startupName, cp.domain, cp.name, cp.title,
        cp.category, cp.email, cp.confidenceStatus, cp.sourceLabel, cp.sourceUrl, cp.verifiedAt
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

function initLocalStore(): GlobalLocalStore {
  if (globalThis.__commonGroundStoreV4) return globalThis.__commonGroundStoreV4;

  const fsMod = getBuiltinNodeModule<typeof import("node:fs")>("node:fs");
  const osMod = getBuiltinNodeModule<typeof import("node:os")>("node:os");
  const pathMod = getBuiltinNodeModule<typeof import("node:path")>("node:path");
  const sqliteMod = getBuiltinNodeModule<{ DatabaseSync: new (p: string) => SqliteDatabase }>("node:sqlite");

  if (!fsMod || !osMod || !pathMod) {
    const emptyMem: GlobalLocalStore = {
      engine: "json-store",
      dbPath: "memory",
      db: null,
      jsonStore: {
        users: [],
        customFounders: [],
        candidateProfiles: {},
        outreachRecords: [],
        opportunities: [],
        contactPoints: buildSeedContactPoints(),
        contributions: [],
        suppressionList: [],
        auditLogs: [],
      },
    };
    globalThis.__commonGroundStoreV4 = emptyMem;
    return emptyMem;
  }

  let dataDir = pathMod.join(process.cwd(), "data");
  try {
    fsMod.mkdirSync(dataDir, { recursive: true });
    fsMod.accessSync(dataDir, fsMod.constants.W_OK);
  } catch {
    dataDir = pathMod.join(osMod.tmpdir(), "commonground-data");
    fsMod.mkdirSync(dataDir, { recursive: true });
  }

  if (sqliteMod?.DatabaseSync) {
    const dbPath = pathMod.join(dataDir, "commonground.db");
    try {
      const db = new sqliteMod.DatabaseSync(dbPath);
      db.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA busy_timeout = 3000;

        CREATE TABLE IF NOT EXISTS founders (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, startup_id TEXT NOT NULL,
          startup_name TEXT NOT NULL, domain TEXT NOT NULL, website TEXT NOT NULL, city TEXT NOT NULL,
          stage TEXT NOT NULL, sector TEXT NOT NULL, team_size_estimate TEXT NOT NULL,
          one_liner TEXT NOT NULL, why_work_here TEXT NOT NULL, recent_milestone TEXT NOT NULL,
          hiring_focus_json TEXT NOT NULL, education_json TEXT NOT NULL, normalized_schools_json TEXT NOT NULL,
          past_companies_json TEXT NOT NULL, skills_json TEXT NOT NULL, bio TEXT NOT NULL,
          inferred_email_pattern TEXT NOT NULL, safe_demo_email TEXT NOT NULL, mx_provider TEXT NOT NULL,
          email_confidence TEXT NOT NULL, verification_method TEXT NOT NULL, source_url TEXT NOT NULL,
          source_note TEXT NOT NULL, is_custom INTEGER NOT NULL DEFAULT 0,
          source_channel TEXT NOT NULL DEFAULT 'curated', mca_status TEXT,
          owner_user_id TEXT NOT NULL DEFAULT 'system', created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_founders_startup ON founders(startup_id);
        CREATE INDEX IF NOT EXISTS idx_founders_domain ON founders(domain);

        CREATE TABLE IF NOT EXISTS candidate_profiles (
          id TEXT PRIMARY KEY, payload_json TEXT NOT NULL, updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS outreach_records (
          id TEXT PRIMARY KEY, founder_id TEXT NOT NULL, founder_name TEXT NOT NULL, founder_role TEXT NOT NULL,
          startup_name TEXT NOT NULL, domain TEXT NOT NULL, safe_target_email TEXT NOT NULL,
          test_recipient_email TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
          match_score INTEGER NOT NULL, reasons_json TEXT NOT NULL, status TEXT NOT NULL,
          sent_at TEXT NOT NULL, updated_at TEXT NOT NULL, delivery_mode TEXT NOT NULL,
          preview_url TEXT, notes TEXT NOT NULL DEFAULT '', user_id TEXT NOT NULL DEFAULT 'guest'
        );
        CREATE INDEX IF NOT EXISTS idx_outreach_status ON outreach_records(status);
        CREATE INDEX IF NOT EXISTS idx_outreach_sent ON outreach_records(sent_at DESC);

        CREATE TABLE IF NOT EXISTS opportunities (
          id TEXT PRIMARY KEY, source TEXT NOT NULL, company_name TEXT NOT NULL, domain TEXT NOT NULL,
          job_title TEXT NOT NULL, location TEXT NOT NULL, opportunity_url TEXT NOT NULL,
          classification TEXT NOT NULL, matched_founder_id TEXT, user_id TEXT NOT NULL DEFAULT 'guest',
          received_at TEXT NOT NULL, created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_opps_domain ON opportunities(domain);

        CREATE TABLE IF NOT EXISTS contact_points (
          id TEXT PRIMARY KEY, founder_id TEXT NOT NULL, startup_name TEXT NOT NULL, domain TEXT NOT NULL,
          name TEXT NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL, email TEXT NOT NULL,
          confidence_status TEXT NOT NULL, source_label TEXT NOT NULL, source_url TEXT NOT NULL, verified_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_cp_domain ON contact_points(domain);

        CREATE TABLE IF NOT EXISTS contributions (
          id TEXT PRIMARY KEY, contributor_email TEXT NOT NULL, startup_name TEXT NOT NULL, domain TEXT NOT NULL,
          founder_name TEXT NOT NULL, founder_role TEXT NOT NULL, contact_category TEXT NOT NULL,
          contact_email TEXT NOT NULL, evidence_url TEXT NOT NULL, cin_number TEXT, status TEXT NOT NULL,
          validation_notes TEXT NOT NULL, created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS suppression_list (
          id TEXT PRIMARY KEY, target TEXT NOT NULL UNIQUE, reason TEXT NOT NULL, created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, full_name TEXT NOT NULL, password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'member', auth_provider TEXT NOT NULL DEFAULT 'password',
          google_sub TEXT, avatar_url TEXT, created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

        CREATE TABLE IF NOT EXISTS audit_logs (
          id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL,
          detail TEXT NOT NULL, created_at TEXT NOT NULL
        );
      `);

      ensureLocalColumn(db, "founders", "source_channel", "TEXT NOT NULL DEFAULT 'curated'");
      ensureLocalColumn(db, "founders", "mca_status", "TEXT");
      ensureLocalColumn(db, "founders", "owner_user_id", "TEXT NOT NULL DEFAULT 'system'");
      ensureLocalColumn(db, "opportunities", "user_id", "TEXT NOT NULL DEFAULT 'guest'");
      ensureLocalColumn(db, "outreach_records", "user_id", "TEXT NOT NULL DEFAULT 'guest'");
      ensureLocalColumn(db, "users", "auth_provider", "TEXT NOT NULL DEFAULT 'password'");
      ensureLocalColumn(db, "users", "google_sub", "TEXT");
      ensureLocalColumn(db, "users", "avatar_url", "TEXT");

      seedFoundersIntoSqlite(db);

      const relPath = pathMod.relative(process.cwd(), dbPath) || dbPath;
      const state: GlobalLocalStore = {
        engine: "sqlite (node:sqlite)",
        dbPath: relPath,
        db,
        jsonStore: null,
      };
      globalThis.__commonGroundStoreV4 = state;
      return state;
    } catch (err) {
      console.warn("SQLite init fell back to JSON store:", err);
    }
  }

  const jsonPath = pathMod.join(dataDir, "commonground-store.json");
  const initialPayload: JsonStorePayload = {
    users: [],
    customFounders: [],
    candidateProfiles: {},
    outreachRecords: [],
    opportunities: [],
    contactPoints: buildSeedContactPoints(),
    contributions: [],
    suppressionList: [],
    auditLogs: [],
  };
  if (fsMod.existsSync(jsonPath)) {
    try {
      const parsed = JSON.parse(fsMod.readFileSync(jsonPath, "utf8")) as Partial<JsonStorePayload>;
      Object.assign(initialPayload, parsed);
    } catch {
      // Keep clean defaults
    }
  }
  const state: GlobalLocalStore = {
    engine: "json-store",
    dbPath: jsonPath,
    db: null,
    jsonStore: initialPayload,
  };
  globalThis.__commonGroundStoreV4 = state;
  return state;
}

function persistJsonFallback(store: GlobalLocalStore): void {
  if (!store.jsonStore || store.dbPath === "memory") return;
  const fsMod = getBuiltinNodeModule<typeof import("node:fs")>("node:fs");
  fsMod?.writeFileSync(store.dbPath, JSON.stringify(store.jsonStore, null, 2), "utf8");
}

/** Raw SQL access (Cloudflare D1 in production, node:sqlite locally) for newer tables. */
export async function getSql(): Promise<SqlExecutor> {
  const { exec } = await resolveExecutor();
  if (!exec) throw new Error("SQL storage unavailable (needs Cloudflare D1 or Node 22+ node:sqlite).");
  return exec;
}

async function resolveExecutor(): Promise<{ exec: SqlExecutor | null; local: GlobalLocalStore | null }> {
  const cfEnv = await getCloudflareBindings();
  if (cfEnv?.DB) {
    const exec = createD1Executor(cfEnv.DB);
    if (!globalThis.__commonGroundD1SeedChecked) {
      globalThis.__commonGroundD1SeedChecked = true;
      try {
        const countRow = await exec.get<{ total: number }>("SELECT COUNT(*) AS total FROM founders");
        if (!countRow || Number(countRow.total) === 0) {
          const now = new Date().toISOString();
          for (const f of FOUNDERS_DB) {
            await exec.run(
              `INSERT OR IGNORE INTO founders (
                id, name, role, startup_id, startup_name, domain, website, city, stage, sector,
                team_size_estimate, one_liner, why_work_here, recent_milestone,
                hiring_focus_json, education_json, normalized_schools_json,
                past_companies_json, skills_json, bio,
                inferred_email_pattern, safe_demo_email, mx_provider,
                email_confidence, verification_method, source_url, source_note,
                is_custom, source_channel, mca_status, owner_user_id, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'curated', 'Indian Private Limited / LLP Pool', 'system', ?)`,
              f.id, f.name, f.role, f.startupId, f.startupName, f.domain, f.website, f.city, f.stage, f.sector,
              f.teamSizeEstimate, f.oneLiner, f.whyWorkHere, f.recentMilestone,
              JSON.stringify(f.hiringFocus), JSON.stringify(f.education), JSON.stringify(f.normalizedSchools),
              JSON.stringify(f.pastCompanies), JSON.stringify(f.skillsAndDomains), f.bio,
              f.inferredEmailPattern, f.safeDemoEmail, f.mxProvider, f.emailConfidence,
              f.verificationMethod, f.sourceUrl, f.sourceNote, now
            );
          }
        }
      } catch (err) {
        console.warn("D1 startup seed check skipped:", err);
      }
    }
    return { exec, local: null };
  }

  const local = initLocalStore();
  if (local.db) {
    const sqlite = local.db;
    return {
      exec: {
        engine: local.engine,
        dbLabel: local.dbPath,
        isD1: false,
        async run(sql, ...params) {
          const info = sqlite.prepare(sql).run(...params);
          return { changes: Number(info.changes ?? 0) };
        },
        async get<T>(sql: string, ...params: unknown[]) {
          return (sqlite.prepare(sql).get(...params) as T | undefined) ?? null;
        },
        async all<T>(sql: string, ...params: unknown[]) {
          return sqlite.prepare(sql).all(...params) as T[];
        },
      },
      local,
    };
  }
  return { exec: null, local };
}

export async function recordAuditLog(
  actor: string,
  action: string,
  target: string,
  detail: string
): Promise<AuditLogEntry> {
  const entry: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actor,
    action,
    target,
    detail,
    createdAt: new Date().toISOString(),
  };

  const { exec, local } = await resolveExecutor();
  if (exec) {
    await exec.run(
      "INSERT INTO audit_logs (id, actor, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      entry.id, entry.actor, entry.action, entry.target, entry.detail, entry.createdAt
    );
    return entry;
  }
  local!.jsonStore!.auditLogs.unshift(entry);
  persistJsonFallback(local!);
  return entry;
}

export async function listAuditLogs(limit = 40): Promise<AuditLogEntry[]> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const rows = await exec.all<Record<string, unknown>>(
      "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?",
      limit
    );
    return rows.map((r) => ({
      id: String(r.id),
      actor: String(r.actor),
      action: String(r.action),
      target: String(r.target),
      detail: String(r.detail),
      createdAt: String(r.created_at),
    }));
  }
  return local!.jsonStore!.auditLogs.slice(0, limit);
}

export async function getDatabaseMeta(): Promise<DatabaseMeta> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const [fRow, cRow, oRow, oppRow, conRow, supRow] = await Promise.all([
      exec.get<{ total: number }>("SELECT COUNT(*) AS total FROM founders"),
      exec.get<{ custom: number }>("SELECT COUNT(*) AS custom FROM founders WHERE is_custom = 1"),
      exec.get<{ total: number }>("SELECT COUNT(*) AS total FROM outreach_records"),
      exec.get<{ total: number }>("SELECT COUNT(*) AS total FROM opportunities"),
      exec.get<{ total: number }>("SELECT COUNT(*) AS total FROM contributions"),
      exec.get<{ total: number }>("SELECT COUNT(*) AS total FROM suppression_list"),
    ]);
    return {
      engine: exec.engine,
      dbPath: exec.dbLabel,
      totalFounders: Number(fRow?.total || 0),
      customFounders: Number(cRow?.custom || 0),
      outreachCount: Number(oRow?.total || 0),
      opportunitiesCount: Number(oppRow?.total || 0),
      contributionsCount: Number(conRow?.total || 0),
      suppressionCount: Number(supRow?.total || 0),
    };
  }

  const js = local!.jsonStore!;
  return {
    engine: local!.engine,
    dbPath: local!.dbPath,
    totalFounders: FOUNDERS_DB.length + js.customFounders.length,
    customFounders: js.customFounders.length,
    outreachCount: js.outreachRecords.length,
    opportunitiesCount: js.opportunities.length,
    contributionsCount: js.contributions.length,
    suppressionCount: js.suppressionList.length,
  };
}

export async function listAllFounders(): Promise<FounderProfile[]> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const rows = await exec.all<Record<string, unknown>>(
      "SELECT * FROM founders ORDER BY is_custom DESC, created_at DESC"
    );
    return rows.map(rowToFounder);
  }
  return [...local!.jsonStore!.customFounders.map((f) => ({ ...f, isCustom: true })), ...FOUNDERS_DB];
}

export async function getFounderById(id: string): Promise<FounderProfile | null> {
  const { exec } = await resolveExecutor();
  if (exec) {
    const row = await exec.get<Record<string, unknown>>("SELECT * FROM founders WHERE id = ?", id);
    return row ? rowToFounder(row) : null;
  }
  const all = await listAllFounders();
  return all.find((f) => f.id === id) || null;
}

export async function addCustomFounder(
  founder: FounderProfile,
  ownerUserId = "guest"
): Promise<FounderProfile> {
  const stamped: FounderProfile = {
    ...founder,
    isCustom: true,
    ownerUserId,
    sourceChannel: founder.sourceChannel || "manual",
  };
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const now = new Date().toISOString();
    await exec.run(
      `INSERT INTO founders (
        id, name, role, startup_id, startup_name, domain, website, city, stage, sector,
        team_size_estimate, one_liner, why_work_here, recent_milestone,
        hiring_focus_json, education_json, normalized_schools_json,
        past_companies_json, skills_json, bio,
        inferred_email_pattern, safe_demo_email, mx_provider,
        email_confidence, verification_method, source_url, source_note,
        is_custom, source_channel, mca_status, owner_user_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      stamped.id, stamped.name, stamped.role, stamped.startupId, stamped.startupName, stamped.domain,
      stamped.website, stamped.city, stamped.stage, stamped.sector, stamped.teamSizeEstimate,
      stamped.oneLiner, stamped.whyWorkHere, stamped.recentMilestone,
      JSON.stringify(stamped.hiringFocus), JSON.stringify(stamped.education),
      JSON.stringify(stamped.normalizedSchools), JSON.stringify(stamped.pastCompanies),
      JSON.stringify(stamped.skillsAndDomains), stamped.bio, stamped.inferredEmailPattern,
      stamped.safeDemoEmail, stamped.mxProvider, stamped.emailConfidence,
      stamped.verificationMethod, stamped.sourceUrl, stamped.sourceNote,
      stamped.sourceChannel || "manual", stamped.mcaStatus || null, ownerUserId, now
    );

    await upsertContactPoint({
      id: `cp-${stamped.id}-primary`,
      founderId: stamped.id,
      startupName: stamped.startupName,
      domain: stamped.domain,
      name: stamped.name,
      title: stamped.role,
      category: "Founder",
      email: stamped.safeDemoEmail,
      confidenceStatus: deriveContactConfidence(stamped),
      sourceLabel: stamped.sourceNote,
      sourceUrl: stamped.sourceUrl,
      verifiedAt: now,
    });

    await recordAuditLog(
      ownerUserId,
      "founder_added",
      stamped.domain,
      `Added ${stamped.name} (${stamped.startupName}) via ${stamped.sourceChannel}`
    );
    return stamped;
  }

  local!.jsonStore!.customFounders.unshift(stamped);
  persistJsonFallback(local!);
  return stamped;
}

export async function deleteCustomFounder(
  id: string,
  requesterId?: string,
  requesterRole: "member" | "moderator" = "member"
): Promise<boolean> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const existing = await exec.get<{ owner_user_id?: string }>(
      "SELECT owner_user_id FROM founders WHERE id = ? AND is_custom = 1",
      id
    );
    if (!existing) return false;

    const owner = String(existing.owner_user_id || "system");
    const allowed =
      requesterRole === "moderator" ||
      owner === "guest" ||
      owner === "system" ||
      (requesterId && owner === requesterId);
    if (!allowed) return false;

    const info = await exec.run("DELETE FROM founders WHERE id = ? AND is_custom = 1", id);
    if (info.changes > 0) {
      await exec.run(
        exec.isD1
          ? "DELETE FROM contact_points WHERE founder_id = ? OR person_id = ?"
          : "DELETE FROM contact_points WHERE founder_id = ?",
        ...(exec.isD1 ? [id, id] : [id])
      );
      await recordAuditLog(requesterId || "user", "founder_removed", id, "Removed custom startup entry");
      return true;
    }
    return false;
  }
  const before = local!.jsonStore!.customFounders.length;
  local!.jsonStore!.customFounders = local!.jsonStore!.customFounders.filter((f) => f.id !== id);
  const changed = local!.jsonStore!.customFounders.length !== before;
  if (changed) persistJsonFallback(local!);
  return changed;
}

export async function listContactPoints(domainOrFounderId?: string): Promise<CompanyContactPoint[]> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    if (domainOrFounderId) {
      const sql = exec.isD1
        ? "SELECT *, company_domain AS domain, COALESCE(founder_id, person_id) AS founder_id FROM contact_points WHERE company_domain = ? OR founder_id = ? OR person_id = ? ORDER BY verified_at DESC"
        : "SELECT * FROM contact_points WHERE domain = ? OR founder_id = ? ORDER BY verified_at DESC";
      const params = exec.isD1
        ? [domainOrFounderId, domainOrFounderId, domainOrFounderId]
        : [domainOrFounderId, domainOrFounderId];
      const rows = await exec.all<Record<string, unknown>>(sql, ...params);
      return rows.map(rowToContactPoint);
    }
    const sql = exec.isD1
      ? "SELECT *, company_domain AS domain, COALESCE(founder_id, person_id) AS founder_id FROM contact_points ORDER BY verified_at DESC"
      : "SELECT * FROM contact_points ORDER BY verified_at DESC";
    const rows = await exec.all<Record<string, unknown>>(sql);
    return rows.map(rowToContactPoint);
  }
  const all = local!.jsonStore!.contactPoints;
  if (!domainOrFounderId) return all;
  return all.filter((c) => c.domain === domainOrFounderId || c.founderId === domainOrFounderId);
}

export async function upsertContactPoint(cp: CompanyContactPoint): Promise<CompanyContactPoint> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    if (exec.isD1) {
      await exec.run(
        `INSERT INTO contact_points (
          id, person_id, founder_id, startup_name, company_domain, name, title, category, email,
          confidence_status, source_label, source_url, verified_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          confidence_status = excluded.confidence_status,
          source_label = excluded.source_label,
          verified_at = excluded.verified_at`,
        cp.id, cp.founderId, cp.founderId, cp.startupName, cp.domain, cp.name, cp.title,
        cp.category, cp.email, cp.confidenceStatus, cp.sourceLabel, cp.sourceUrl, cp.verifiedAt
      );
    } else {
      await exec.run(
        `INSERT INTO contact_points (
          id, founder_id, startup_name, domain, name, title, category, email,
          confidence_status, source_label, source_url, verified_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          confidence_status = excluded.confidence_status,
          source_label = excluded.source_label,
          verified_at = excluded.verified_at`,
        cp.id, cp.founderId, cp.startupName, cp.domain, cp.name, cp.title,
        cp.category, cp.email, cp.confidenceStatus, cp.sourceLabel, cp.sourceUrl, cp.verifiedAt
      );
    }
    return cp;
  }

  local!.jsonStore!.contactPoints = [
    cp,
    ...local!.jsonStore!.contactPoints.filter((c) => c.id !== cp.id),
  ];
  persistJsonFallback(local!);
  return cp;
}

export async function listOpportunities(userId = "guest"): Promise<OpportunitySignal[]> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const rows = await exec.all<Record<string, unknown>>(
      "SELECT * FROM opportunities WHERE user_id = ? ORDER BY created_at DESC",
      userId
    );
    return rows.map(rowToOpportunity);
  }
  return local!.jsonStore!.opportunities
    .filter((o) => (o.userId || "guest") === userId)
    .map(({ userId: _u, ...rest }) => rest);
}

export async function insertOpportunity(
  opp: OpportunitySignal,
  userId = "guest"
): Promise<OpportunitySignal> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    await exec.run(
      `INSERT INTO opportunities (
        id, user_id, source, company_name, domain, job_title, location,
        opportunity_url, classification, matched_founder_id, received_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      opp.id, userId, opp.source, opp.companyName, opp.domain, opp.jobTitle,
      opp.location, opp.opportunityUrl, opp.classification,
      opp.matchedFounderId || null, opp.receivedAt, opp.createdAt
    );
    await recordAuditLog(
      userId,
      "opportunity_imported",
      opp.domain,
      `${opp.source}: ${opp.jobTitle} (${opp.classification})`
    );
    return opp;
  }

  local!.jsonStore!.opportunities.unshift({ ...opp, userId });
  persistJsonFallback(local!);
  return opp;
}

export async function listContributions(): Promise<ContributorSubmission[]> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const rows = await exec.all<Record<string, unknown>>(
      "SELECT * FROM contributions ORDER BY created_at DESC"
    );
    return rows.map(rowToContribution);
  }
  return [...local!.jsonStore!.contributions];
}

export async function insertContribution(sub: ContributorSubmission): Promise<ContributorSubmission> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    await exec.run(
      `INSERT INTO contributions (
        id, contributor_email, startup_name, domain, founder_name, founder_role,
        contact_category, contact_email, evidence_url, cin_number,
        status, validation_notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      sub.id, sub.contributorEmail, sub.startupName, sub.domain, sub.founderName, sub.founderRole,
      sub.contactCategory, sub.contactEmail, sub.evidenceUrl, sub.cinNumber || null,
      sub.status, sub.validationNotes, sub.createdAt
    );
    await recordAuditLog(
      sub.contributorEmail,
      `contribution_${sub.status}`,
      sub.domain,
      sub.validationNotes
    );
    return sub;
  }

  local!.jsonStore!.contributions.unshift(sub);
  persistJsonFallback(local!);
  return sub;
}

export async function getContributorReputation(
  contributorEmail?: string
): Promise<ContributorReputation> {
  const all = await listContributions();
  const mine = contributorEmail
    ? all.filter((c) => c.contributorEmail.toLowerCase() === contributorEmail.toLowerCase())
    : all;

  const acceptedCount = mine.filter((c) => c.status === "accepted").length;
  const pendingCount = mine.filter((c) => c.status === "pending").length;
  const rejectedCount = mine.filter((c) => c.status === "rejected").length;
  const decided = acceptedCount + rejectedCount;
  const accuracyRate = decided > 0 ? Math.round((acceptedCount / decided) * 100) : 100;
  const points = Math.max(0, acceptedCount * 25 + pendingCount * 5 - rejectedCount * 15);
  const level = points >= 100 ? 3 : points >= 45 ? 2 : 1;
  const badge =
    level >= 3
      ? "Verified Trusted Curator"
      : level === 2
        ? "Verified Contributor"
        : "Community Scout";

  return {
    totalSubmissions: mine.length,
    acceptedCount,
    pendingCount,
    rejectedCount,
    accuracyRate,
    points,
    level,
    badge,
  };
}

export async function listSuppressions(): Promise<SuppressionEntry[]> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const rows = await exec.all<Record<string, unknown>>(
      "SELECT * FROM suppression_list ORDER BY created_at DESC"
    );
    return rows.map((r) => ({
      id: String(r.id),
      target: String(r.target),
      reason: r.reason as SuppressionEntry["reason"],
      createdAt: String(r.created_at),
    }));
  }
  return [...local!.jsonStore!.suppressionList];
}

export async function addSuppression(
  target: string,
  reason: SuppressionEntry["reason"]
): Promise<SuppressionEntry> {
  const normalized = target.trim().toLowerCase();
  const entry: SuppressionEntry = {
    id: `sup-${Date.now()}`,
    target: normalized,
    reason,
    createdAt: new Date().toISOString(),
  };

  const { exec, local } = await resolveExecutor();
  if (exec) {
    await exec.run(
      `INSERT INTO suppression_list (id, target, reason, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(target) DO UPDATE SET
         reason = excluded.reason,
         created_at = excluded.created_at`,
      entry.id, entry.target, entry.reason, entry.createdAt
    );
    await recordAuditLog("safety-guard", "suppression_added", normalized, reason);
    return entry;
  }

  local!.jsonStore!.suppressionList = [
    entry,
    ...local!.jsonStore!.suppressionList.filter((s) => s.target !== normalized),
  ];
  persistJsonFallback(local!);
  return entry;
}

export async function removeSuppression(targetOrId: string): Promise<boolean> {
  const normalized = targetOrId.trim().toLowerCase();
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const info = await exec.run(
      "DELETE FROM suppression_list WHERE id = ? OR target = ?",
      targetOrId,
      normalized
    );
    if (info.changes > 0) {
      await recordAuditLog("user", "suppression_removed", normalized, "Removed from suppression list");
      return true;
    }
    return false;
  }
  const before = local!.jsonStore!.suppressionList.length;
  local!.jsonStore!.suppressionList = local!.jsonStore!.suppressionList.filter(
    (s) => s.id !== targetOrId && s.target !== normalized
  );
  const changed = local!.jsonStore!.suppressionList.length !== before;
  if (changed) persistJsonFallback(local!);
  return changed;
}

export async function isSuppressedTarget(emailOrDomain: string): Promise<boolean> {
  const norm = emailOrDomain.trim().toLowerCase();
  const domain = norm.includes("@") ? norm.split("@")[1] : norm;
  const list = await listSuppressions();
  return list.some((s) => s.target === norm || s.target === domain);
}

export async function createUserAccount(params: {
  email: string;
  fullName: string;
  passwordHash: string;
}): Promise<AuthenticatedUser> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const user: StoredUserRecord = {
    id: `usr-${crypto.randomUUID()}`,
    email: normalizedEmail,
    fullName: params.fullName.trim(),
    passwordHash: params.passwordHash,
    role: "member",
    authProvider: "password",
    createdAt: new Date().toISOString(),
  };

  const { exec, local } = await resolveExecutor();
  if (exec) {
    await exec.run(
      `INSERT INTO users (id, email, full_name, password_hash, role, auth_provider, created_at)
       VALUES (?, ?, ?, ?, ?, 'password', ?)`,
      user.id, user.email, user.fullName, user.passwordHash, user.role, user.createdAt
    );
  } else {
    local!.jsonStore!.users.push(user);
    persistJsonFallback(local!);
  }

  await recordAuditLog(user.email, "user_registered", user.id, "Created password-authenticated account");
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    authProvider: "password",
  };
}

export async function upsertGoogleUser(params: {
  email: string;
  fullName: string;
  googleSub: string;
  avatarUrl?: string;
}): Promise<AuthenticatedUser> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const { exec, local } = await resolveExecutor();

  if (exec) {
    const existing = await exec.get<Record<string, unknown>>(
      "SELECT * FROM users WHERE google_sub = ? OR email = ? LIMIT 1",
      params.googleSub,
      normalizedEmail
    );
    if (existing) {
      const uid = String(existing.id);
      const nextName = params.fullName.trim() || String(existing.full_name);
      // Pre-hijack guard: password sign-up never proved email ownership, Google just did.
      // The first time Google claims an email, any earlier password is dropped, so whoever
      // registered it before can no longer get in. (They can still use Google if it's theirs.)
      const firstGoogleClaim = !existing.google_sub;
      await exec.run(
        `UPDATE users SET full_name = ?, google_sub = ?, avatar_url = ?${firstGoogleClaim ? ", password_hash = ''" : ""} WHERE id = ?`,
        nextName,
        params.googleSub,
        params.avatarUrl || null,
        uid
      );
      if (firstGoogleClaim) await exec.run(`DELETE FROM sessions WHERE user_id = ?`, uid).catch(() => {});
      await recordAuditLog(normalizedEmail, "user_login_google", uid, "Signed in via Google OAuth");
      return {
        id: uid,
        email: String(existing.email),
        fullName: nextName,
        role: (existing.role as "member" | "moderator") || "member",
        authProvider: "google",
        avatarUrl: params.avatarUrl || (existing.avatar_url ? String(existing.avatar_url) : undefined),
      };
    }

    const uid = `usr-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await exec.run(
      `INSERT INTO users (id, email, full_name, password_hash, role, auth_provider, google_sub, avatar_url, created_at)
       VALUES (?, ?, ?, '', 'member', 'google', ?, ?, ?)`,
      uid, normalizedEmail, params.fullName.trim() || normalizedEmail.split("@")[0],
      params.googleSub, params.avatarUrl || null, now
    );
    await recordAuditLog(normalizedEmail, "user_registered_google", uid, "Created account via Google OAuth");
    return {
      id: uid,
      email: normalizedEmail,
      fullName: params.fullName.trim() || normalizedEmail.split("@")[0],
      role: "member",
      authProvider: "google",
      avatarUrl: params.avatarUrl,
    };
  }

  const users = local!.jsonStore!.users;
  const idx = users.findIndex((u) => u.googleSub === params.googleSub || u.email === normalizedEmail);
  if (idx >= 0) {
    const firstGoogleClaim = !users[idx].googleSub;
    users[idx] = { ...users[idx], googleSub: params.googleSub, avatarUrl: params.avatarUrl, ...(firstGoogleClaim ? { passwordHash: "" } : {}) };
    persistJsonFallback(local!);
    return {
      id: users[idx].id,
      email: users[idx].email,
      fullName: users[idx].fullName,
      role: users[idx].role,
      authProvider: "google",
      avatarUrl: users[idx].avatarUrl,
    };
  }
  const created: StoredUserRecord = {
    id: `usr-${crypto.randomUUID()}`,
    email: normalizedEmail,
    fullName: params.fullName.trim() || normalizedEmail.split("@")[0],
    passwordHash: "",
    role: "member",
    authProvider: "google",
    googleSub: params.googleSub,
    avatarUrl: params.avatarUrl,
    createdAt: new Date().toISOString(),
  };
  users.push(created);
  persistJsonFallback(local!);
  return {
    id: created.id,
    email: created.email,
    fullName: created.fullName,
    role: created.role,
    authProvider: "google",
    avatarUrl: created.avatarUrl,
  };
}

export async function findUserByEmail(
  email: string
): Promise<(AuthenticatedUser & { passwordHash: string }) | null> {
  const normalized = email.trim().toLowerCase();
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const row = await exec.get<Record<string, unknown>>(
      "SELECT * FROM users WHERE email = ?",
      normalized
    );
    if (!row) return null;
    const provider = String(row.auth_provider || "password");
    return {
      id: String(row.id),
      email: String(row.email),
      fullName: String(row.full_name),
      passwordHash: String(row.password_hash || ""),
      role: (row.role as "member" | "moderator") || "member",
      authProvider: provider === "google" ? "google" : "password",
      avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
    };
  }
  const u = local!.jsonStore!.users.find((x) => x.email === normalized);
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    passwordHash: u.passwordHash,
    role: u.role,
    authProvider: u.authProvider,
    avatarUrl: u.avatarUrl,
  };
}

export async function getCandidateProfile(userId = "guest"): Promise<UserBackground | null> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const row = await exec.get<{ payload_json?: string }>(
      "SELECT payload_json FROM candidate_profiles WHERE id = ?",
      userId
    );
    if (!row?.payload_json) return null;
    try {
      return JSON.parse(row.payload_json) as UserBackground;
    } catch {
      return null;
    }
  }
  return local!.jsonStore!.candidateProfiles[userId] || null;
}

export async function saveCandidateProfile(
  profile: UserBackground,
  userId = "guest"
): Promise<UserBackground> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    await exec.run(
      `INSERT INTO candidate_profiles (id, payload_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         payload_json = excluded.payload_json,
         updated_at = excluded.updated_at`,
      userId, JSON.stringify(profile), new Date().toISOString()
    );
    return profile;
  }
  local!.jsonStore!.candidateProfiles[userId] = profile;
  persistJsonFallback(local!);
  return profile;
}

export async function listOutreachRecords(userId = "guest"): Promise<OutreachRecord[]> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const rows = await exec.all<Record<string, unknown>>(
      "SELECT * FROM outreach_records WHERE user_id = ? ORDER BY sent_at DESC",
      userId
    );
    return rows.map(rowToOutreach);
  }
  return local!.jsonStore!.outreachRecords
    .filter((r) => (r.userId || "guest") === userId)
    .map(({ userId: _u, ...rest }) => rest);
}

export async function insertOutreachRecord(
  record: OutreachRecord,
  userId = "guest"
): Promise<OutreachRecord> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    await exec.run(
      `INSERT INTO outreach_records (
        id, user_id, founder_id, founder_name, founder_role, startup_name, domain,
        safe_target_email, test_recipient_email, subject, body, match_score,
        reasons_json, status, sent_at, updated_at, delivery_mode, preview_url, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        notes = excluded.notes,
        updated_at = excluded.updated_at
      WHERE outreach_records.user_id = excluded.user_id`,
      record.id, userId, record.founderId, record.founderName, record.founderRole,
      record.startupName, record.domain, record.safeTargetEmail, record.testRecipientEmail,
      record.subject, record.body, record.matchScore, JSON.stringify(record.reasons),
      record.status, record.sentAt, record.updatedAt, record.deliveryMode,
      record.previewUrl ?? null, record.notes
    );
    return record;
  }

  // Same rule as the SQL upsert: an id that belongs to someone else is never overwritten.
  if (local!.jsonStore!.outreachRecords.some((r) => r.id === record.id && (r.userId || "guest") !== userId)) return record;
  local!.jsonStore!.outreachRecords = [
    { ...record, userId },
    ...local!.jsonStore!.outreachRecords.filter((r) => r.id !== record.id),
  ];
  persistJsonFallback(local!);
  return record;
}

export async function updateOutreachRecord(
  id: string,
  patch: Partial<OutreachRecord>,
  userId = "guest"
): Promise<OutreachRecord | null> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const existingRow = await exec.get<Record<string, unknown>>(
      "SELECT * FROM outreach_records WHERE id = ? AND user_id = ?",
      id,
      userId
    );
    if (!existingRow) return null;
    const existing = rowToOutreach(existingRow);
    const updated: OutreachRecord = {
      ...existing,
      ...patch,
      updatedAt: patch.updatedAt || new Date().toISOString(),
    };
    await exec.run(
      `UPDATE outreach_records
       SET status = ?, notes = ?, subject = ?, body = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
      updated.status, updated.notes, updated.subject, updated.body, updated.updatedAt, id, userId
    );
    return updated;
  }

  const idx = local!.jsonStore!.outreachRecords.findIndex(
    (r) => r.id === id && (r.userId || "guest") === userId
  );
  if (idx === -1) return null;
  const updated: OutreachRecord = {
    ...local!.jsonStore!.outreachRecords[idx],
    ...patch,
    updatedAt: patch.updatedAt || new Date().toISOString(),
  };
  local!.jsonStore!.outreachRecords[idx] = { ...updated, userId };
  persistJsonFallback(local!);
  return updated;
}

export async function deleteOutreachRecord(id: string, userId = "guest"): Promise<boolean> {
  const { exec, local } = await resolveExecutor();
  if (exec) {
    const info = await exec.run(
      "DELETE FROM outreach_records WHERE id = ? AND user_id = ?",
      id,
      userId
    );
    return info.changes > 0;
  }
  const before = local!.jsonStore!.outreachRecords.length;
  local!.jsonStore!.outreachRecords = local!.jsonStore!.outreachRecords.filter(
    (r) => !(r.id === id && (r.userId || "guest") === userId)
  );
  const changed = local!.jsonStore!.outreachRecords.length !== before;
  if (changed) persistJsonFallback(local!);
  return changed;
}
