"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LogOut, Paperclip, RefreshCw, Upload } from "lucide-react";
import { AccountMenu } from "@/components/AccountMenu";
import { AuthPanel } from "@/components/AuthPanel";
import { CalendarView } from "@/components/CalendarView";
import { GenerateModal } from "@/components/GenerateModal";
import { JobAlertsView } from "@/components/JobAlertsView";
import { Landing, PreviewData } from "@/components/Landing";
import { AttachMode, DraftEntry, MessagesView, SendOutcome } from "@/components/MessagesView";
import { Onboarding } from "@/components/Onboarding";
import { PeopleView } from "@/components/PeopleView";
import { ProfileChecklist, profileReady } from "@/components/ProfileChecklist";
import { FactsEditor, PlacePicker, RolePicker } from "@/components/ProfileEditor";
import { AppView, Rail } from "@/components/Rail";
import { ScheduleSheet } from "@/components/ScheduleSheet";
import { TrackerView } from "@/components/TrackerView";
import { Logo, WorkingDots, easeOut } from "@/components/ui";
import { EMPTY_USER_BACKGROUND } from "@/data/sample-profiles";
import { api, SESSION_ENDED_EVENT, loadLocal, saveLocal, stashPendingProfile, takePendingProfile } from "@/lib/client-api";
import { clearCv, loadCv, StoredCv, toBase64 } from "@/lib/cv-store";
import { firstName } from "@/lib/email-generator";
import {
  AuthenticatedUser,
  EmailDraft,
  EmailTone,
  FounderProfile,
  OutreachRecord,
  RankedFounder,
  ScheduledEmail,
  UserBackground,
} from "@/types/outreach";

type Stage = "loading" | "landing" | "login" | "onboarding" | "app";

const hasFacts = (p: UserBackground) => p.skills.length + p.education.length + p.projects.length + p.pastCompanies.length > 0;

function toEntry(d: EmailDraft, note?: string): DraftEntry {
  return { founderId: d.founderId, toEmail: d.toEmail, subject: d.subject, body: d.body, tone: d.tone, generatedBy: d.generatedBy, provenance: d.provenance, note };
}

const LINK_LINE = /\n\nMy work: \S+(?=\n\n)/;

async function celebrate() {
  const confetti = (await import("canvas-confetti")).default;
  void confetti({ particleCount: 90, spread: 70, origin: { y: 0.75 }, colors: ["#2f7cf0", "#79b3f5", "#ffffff", "#ff9a62"] });
}

export default function HomePage() {
  const [stage, setStage] = useState<Stage>("loading");
  const [view, setView] = useState<AppView>("people");
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [preview, setPreview] = useState<PreviewData | null>(null);

  const [profile, setProfile] = useState<UserBackground>(EMPTY_USER_BACKGROUND);
  // Founders the client has seen (from People pages or id lookups). Never the whole database.
  const [founderCache, setFounderCache] = useState<Record<string, RankedFounder>>({});
  const [profileVersion, setProfileVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [records, setRecords] = useState<OutreachRecord[]>([]);
  const [drafts, setDrafts] = useState<DraftEntry[]>([]);
  const [draftIndex, setDraftIndex] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [schedule, setSchedule] = useState<ScheduledEmail[]>([]);
  const [attachMode, setAttachMode] = useState<AttachMode>("link");
  const [scheduleTargets, setScheduleTargets] = useState<string[] | null>(null);
  const [cv, setCv] = useState<StoredCv | null>(null);

  const [ranking, setRanking] = useState(false);
  const [rereading, setRereading] = useState(false);
  const [gen, setGen] = useState<{ total: number; done: number; current: string | null } | null>(null);
  const cancelGen = useRef(false);
  const profileLoaded = useRef(false);
  const lastSavedProfile = useRef("");

  const cachedFounders = useMemo(() => Object.values(founderCache), [founderCache]);
  const cacheFounders = useCallback((items: RankedFounder[]) => {
    if (!items.length) return;
    setFounderCache((c) => {
      const next = { ...c };
      for (const f of items) next[f.id] = f;
      return next;
    });
  }, []);

  /** Loads founders by id that aren't cached yet (drafts restored from storage, schedule, tracker). */
  const ensureFounders = useCallback(
    async (ids: string[]): Promise<RankedFounder[]> => {
      const missing = [...new Set(ids)].filter((id) => !founderCache[id]);
      const found: RankedFounder[] = [];
      for (let i = 0; i < missing.length; i += 100) {
        const res = await api(`/api/people?ids=${encodeURIComponent(missing.slice(i, i + 100).join(","))}`).catch(() => null);
        if (res?.ok) found.push(...((await res.json()) as { items: RankedFounder[] }).items);
      }
      cacheFounders(found);
      return [...ids.map((id) => founderCache[id]).filter(Boolean), ...found];
    },
    [founderCache, cacheFounders]
  );

  // ---------- data ----------
  /** Saves the profile if it changed. Returns true when the ranking inputs changed on the server. */
  const saveProfile = useCallback(async (p: UserBackground) => {
    const json = JSON.stringify(p);
    if (json === lastSavedProfile.current) return false;
    const res = await api("/api/workspace", { method: "PUT", body: JSON.stringify({ profile: p }) }).catch(() => null);
    if (!res?.ok) return false;
    lastSavedProfile.current = json;
    return true;
  }, []);

  const loadWorkspace = useCallback(async (u: AuthenticatedUser) => {
    const res = await api("/api/workspace");
    if (!res.ok) return null;
    const data = (await res.json()) as { profile?: UserBackground | null; outreachLog?: OutreachRecord[] };
    setRecords(data.outreachLog ?? []);
    setDrafts(loadLocal<DraftEntry[]>("drafts", u.id, []));
    setAttachMode(loadLocal<AttachMode>("attach", u.id, "link"));
    const p = data.profile ? { ...EMPTY_USER_BACKGROUND, ...data.profile } : null;
    if (p) {
      setProfile(p);
      lastSavedProfile.current = JSON.stringify(p);
    }
    profileLoaded.current = true;
    return p;
  }, []);

  const loadSchedule = useCallback(async () => {
    const res = await api("/api/schedule");
    if (!res.ok) return;
    const data = (await res.json()) as { items: ScheduledEmail[]; sentNow: number };
    setSchedule(data.items);
    if (data.sentNow > 0) {
      const w = await api("/api/workspace");
      if (w.ok) setRecords(((await w.json()) as { outreachLog?: OutreachRecord[] }).outreachLog ?? []);
    }
  }, []);

  /** Runs right after any sign-in: saves a resume parsed before sign-up, then opens the app. */
  const enterAs = useCallback(
    async (u: AuthenticatedUser, pending: UserBackground | null) => {
      setUser(u);
      setRanking(true);
      setStage("app");
      setView("people");
      const serverProfile = await loadWorkspace(u);
      if (pending && hasFacts(pending)) {
        const merged = { ...pending, email: pending.email || u.email, fullName: pending.fullName || u.fullName };
        setProfile(merged);
        await saveProfile(merged);
      } else if (!serverProfile || !hasFacts(serverProfile)) {
        setRanking(false);
        setStage("onboarding");
        return;
      }
      void loadSchedule();
      setRanking(false);
    },
    [loadWorkspace, saveProfile, loadSchedule]
  );

  useEffect(() => {
    void fetch("/api/preview").then((r) => r.json() as Promise<PreviewData>).then(setPreview).catch(() => {});
    void loadCv().then(setCv);
    void (async () => {
      const me = (await (await fetch("/api/auth/me", { credentials: "same-origin" })).json()) as {
        user: AuthenticatedUser | null;
        googleOAuthEnabled: boolean;
      };
      setGoogleEnabled(me.googleOAuthEnabled);
      const params = new URLSearchParams(window.location.search);
      const fromGoogle = params.get("auth") === "google";
      if (params.get("auth") || params.get("auth_error")) window.history.replaceState({}, "", window.location.pathname);
      if (me.user) {
        if (fromGoogle) {
          await enterAs(me.user, takePendingProfile<UserBackground>());
          return;
        }
        setUser(me.user);
        const p = await loadWorkspace(me.user);
        if (p && hasFacts(p)) {
          setStage("app");
          void loadSchedule();
        } else setStage("landing");
      } else {
        setStage("landing");
      }
    })();
  }, [enterAs, loadWorkspace, loadSchedule]);

  // autosave profile + drafts while signed in
  useEffect(() => {
    if (!user || !profileLoaded.current || stage !== "app") return;
    const t = setTimeout(() => {
      void saveProfile(profile).then((changed) => {
        if (!changed) return;
        // Scores depend on the profile: drop stale rows and let People fetch a fresh ranking.
        setFounderCache({});
        setProfileVersion((v) => v + 1);
      });
    }, 700);
    return () => clearTimeout(t);
  }, [profile, user, stage, saveProfile]);
  // Drafts restored from this browser need their founder rows (masked) for the side panel.
  useEffect(() => {
    if (stage !== "app" || !user) return;
    const missing = drafts.map((d) => d.founderId).filter((id) => !founderCache[id]);
    if (missing.length) void ensureFounders(missing);
  }, [drafts, founderCache, stage, user, ensureFounders]);
  // The server ended this session (signed in on another device, expired, or signed out everywhere).
  useEffect(() => {
    const onEnded = () => {
      if (!user) return;
      setUser(null);
      setProfile(EMPTY_USER_BACKGROUND);
      setFounderCache({});
      setRecords([]);
      setDrafts([]);
      setSchedule([]);
      setSelectedIds([]);
      profileLoaded.current = false;
      lastSavedProfile.current = "";
      setNotice("You were signed out because your account signed in on another device, or the session expired. Log in again to continue.");
      setStage("login");
    };
    window.addEventListener(SESSION_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onEnded);
  }, [user]);
  useEffect(() => {
    if (user) saveLocal("drafts", user.id, drafts);
  }, [drafts, user]);
  // check for due scheduled emails every minute while the app is open
  useEffect(() => {
    if (stage !== "app" || !user) return;
    const t = setInterval(() => void loadSchedule(), 60_000);
    return () => clearInterval(t);
  }, [stage, user, loadSchedule]);

  // ---------- drafting ----------
  async function draftFor(founderId: string, tone: EmailTone, mode: "ai" | "template") {
    const p = attachMode === "cv" ? { ...profile, portfolioUrl: "" } : profile;
    const res = await api("/api/draft", { method: "POST", body: JSON.stringify({ founderId, user: p, tone, mode }) });
    const data = (await res.json()) as { draft?: EmailDraft; note?: string; error?: string };
    if (!data.draft) throw new Error(data.error || "Draft failed");
    return toEntry(data.draft, data.note);
  }

  async function generate(ids: string[]) {
    const targets = await ensureFounders(ids);
    if (!targets.length) return;
    cancelGen.current = false;
    setGen({ total: targets.length, done: 0, current: targets[0].name });
    const results: DraftEntry[] = [];
    let next = 0;
    let done = 0;
    const worker = async () => {
      while (next < targets.length && !cancelGen.current) {
        const f = targets[next++];
        setGen((g) => (g ? { ...g, current: f.name } : g));
        try {
          // Template by default: the free 8B model invented achievements in testing. AI rewrite is opt-in.
          results.push(await draftFor(f.id, "direct-builder", "template"));
        } catch {
          // skip this one
        }
        done += 1;
        setGen((g) => (g ? { ...g, done } : g));
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    const order = new Map(targets.map((f, i) => [f.id, i]));
    results.sort((a, b) => (order.get(a.founderId) ?? 0) - (order.get(b.founderId) ?? 0));
    const newIds = new Set(results.map((r) => r.founderId));
    setDrafts((prev) => [...results, ...prev.filter((d) => !newIds.has(d.founderId))]);
    setDraftIndex(0);
    setSelectedIds([]);
    await new Promise((r) => setTimeout(r, 350));
    setGen(null);
    if (results.length) setView("messages");
  }

  function changeAttachMode(m: AttachMode) {
    setAttachMode(m);
    if (user) saveLocal("attach", user.id, m);
    const link = profile.portfolioUrl?.trim();
    setDrafts((ds) =>
      ds.map((d) => {
        if (m === "cv") return { ...d, body: d.body.replace(LINK_LINE, "") };
        if (link && !d.body.includes(link)) return { ...d, body: d.body.replace(/\n\n(Best|Thanks|Cheers|Regards),/, `\n\nMy work: ${link}\n\n$1,`) };
        return d;
      })
    );
  }

  function upsertRecord(founderId: string, entry: DraftEntry, deliveryMode: OutreachRecord["deliveryMode"]) {
    const f = founderCache[founderId];
    if (!f) return;
    const now = new Date().toISOString();
    const existing = records.find((r) => r.founderId === founderId);
    if (existing) {
      setRecords((rs) => rs.map((r) => (r.id === existing.id ? { ...r, updatedAt: now } : r)));
      void api("/api/outreach", { method: "PATCH", body: JSON.stringify({ id: existing.id, patch: { updatedAt: now } }) });
      return;
    }
    const record: OutreachRecord = {
      id: crypto.randomUUID(),
      founderId,
      founderName: f.name,
      founderRole: f.role,
      startupName: f.startupName,
      domain: f.domain,
      safeTargetEmail: entry.toEmail || f.safeDemoEmail,
      testRecipientEmail: user?.email ?? "",
      subject: entry.subject,
      body: entry.body,
      matchScore: f.match.totalScore,
      reasons: f.match.why,
      status: "Test Sent",
      sentAt: now,
      updatedAt: now,
      deliveryMode,
      notes: "",
    };
    setRecords((rs) => [record, ...rs]);
    void api("/api/outreach", { method: "POST", body: JSON.stringify({ record }) });
  }

  async function sendTest(founderId: string, attachCv: boolean): Promise<SendOutcome> {
    const entry = drafts.find((d) => d.founderId === founderId);
    if (!entry) return { kind: "error", message: "Draft not found." };
    await saveProfile(profile);
    let attachment: { filename: string; content: string } | undefined;
    if (attachCv) {
      const stored = await loadCv();
      if (stored) attachment = { filename: stored.name, content: toBase64(stored.data) };
    }
    try {
      const res = await api("/api/send-test", { method: "POST", body: JSON.stringify({ founderId, subject: entry.subject, body: entry.body, attachment }) });
      const data = (await res.json()) as { delivered?: boolean; deliveryMode?: OutreachRecord["deliveryMode"]; reason?: string; to?: string; error?: string };
      if (data.delivered) {
        upsertRecord(founderId, entry, data.deliveryMode ?? "resend-api");
        void celebrate();
        return { kind: "delivered", to: data.to || user?.email || "" };
      }
      if (data.reason === "no-mail-service") return { kind: "no-service", to: data.to || user?.email || "" };
      return { kind: "error", message: data.error || "The test could not be sent." };
    } catch {
      return { kind: "error", message: "Connection hiccup. Try again?" };
    }
  }

  async function confirmSchedule(items: { founderId: string; sendAt: string }[]) {
    const payload = items
      .map((it) => {
        const d = drafts.find((x) => x.founderId === it.founderId);
        return d ? { founderId: it.founderId, sendAt: it.sendAt, subject: d.subject, body: d.body } : null;
      })
      .filter(Boolean);
    const res = await api("/api/schedule", { method: "POST", body: JSON.stringify({ items: payload }) });
    const data = (await res.json()) as { items?: ScheduledEmail[]; error?: string };
    if (!res.ok || !data.items) throw new Error(data.error || "Couldn't schedule.");
    setSchedule(data.items);
    setScheduleTargets(null);
    setView("calendar");
    void celebrate();
  }

  async function patchSchedule(body: Record<string, unknown>) {
    const res = await api("/api/schedule", { method: "PATCH", body: JSON.stringify(body) });
    if (res.ok) setSchedule(((await res.json()) as { items: ScheduledEmail[] }).items);
  }

  async function signOut(everywhere = false) {
    await api(everywhere ? "/api/auth/logout-all" : "/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setProfile(EMPTY_USER_BACKGROUND);
    setFounderCache({});
    setRecords([]);
    setDrafts([]);
    setSchedule([]);
    setSelectedIds([]);
    profileLoaded.current = false;
    lastSavedProfile.current = "";
    setStage("landing");
  }

  /** Re-run extraction on the resume text we already have, keeping the user's own edits. */
  async function rereadResume() {
    if (!profile.rawCvText) return;
    setRereading(true);
    try {
      const res = await fetch("/api/parse-cv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: profile.rawCvText }),
      });
      const data = (await res.json()) as { profile?: UserBackground };
      if (!data.profile) return;
      const x = data.profile;
      const union = (a: string[], b: string[]) => [...a, ...b.filter((v) => !a.some((u) => u.toLowerCase() === v.toLowerCase()))];
      const merged: UserBackground = {
        ...profile,
        fullName: profile.fullName || x.fullName,
        email: profile.email || x.email,
        currentRole: profile.currentRole || x.currentRole,
        portfolioUrl: profile.portfolioUrl || x.portfolioUrl,
        education: union(profile.education, x.education),
        pastCompanies: union(profile.pastCompanies, x.pastCompanies),
        skills: union(profile.skills, x.skills),
        projects: profile.projects.length ? profile.projects : x.projects,
        extractedAt: x.extractedAt,
        extractionMethod: x.extractionMethod,
      };
      setProfile(merged);
      await saveProfile(merged);
    } finally {
      setRereading(false);
    }
  }

  function markVerified(founderId: string, v: NonNullable<FounderProfile["verification"]>) {
    setFounderCache((c) => (c[founderId] ? { ...c, [founderId]: { ...c[founderId], verification: v } } : c));
  }

  function openDraft(founderId: string) {
    const i = drafts.findIndex((d) => d.founderId === founderId);
    if (i >= 0) {
      setDraftIndex(i);
      setView("messages");
    } else void generate([founderId]);
  }

  // ---------- render ----------
  if (stage === "loading") {
    return (
      <div className="sky flex min-h-screen items-center justify-center text-white">
        <WorkingDots />
      </div>
    );
  }

  if (stage === "landing") {
    return (
      <Landing
        preview={preview}
        signedIn={Boolean(user)}
        onGetStarted={() => setStage(user && hasFacts(profile) ? "app" : "onboarding")}
        onLogIn={() => setStage("login")}
      />
    );
  }

  if (stage === "login") {
    return (
      <div className="sky flex min-h-screen flex-col items-center px-6 py-6">
        <div className="flex w-full max-w-6xl items-center justify-between">
          <button type="button" onClick={() => setStage("landing")}>
            <Logo onSky />
          </button>
          <button type="button" className="btn btn-glass" onClick={() => setStage("onboarding")}>
            New here? Start with your resume
          </button>
        </div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ ease: easeOut, duration: 0.5 }} className="mt-[8vh] flex w-full flex-col items-center">
          <h1 className="display mb-8 text-center text-[52px] text-white">Welcome back.</h1>
          {notice && (
            <p role="status" className="mb-6 max-w-md rounded-2xl bg-white/90 px-5 py-3 text-center text-[14.5px] text-ink shadow-[var(--lift)]">
              {notice}
            </p>
          )}
          <AuthPanel initialMode="login" googleEnabled={googleEnabled} onSignedIn={(u) => { setNotice(null); void enterAs(u, null); }} />
        </motion.div>
      </div>
    );
  }

  if (stage === "onboarding") {
    return (
      <Onboarding
        profile={profile}
        signedIn={Boolean(user)}
        googleEnabled={googleEnabled}
        onProfileChange={setProfile}
        onSignedIn={(u) => void enterAs(u, profile)}
        onBeforeGoogle={() => stashPendingProfile(profile)}
        onDone={() => user && void enterAs(user, profile)}
        onExit={() => setStage(user && hasFacts(profile) ? "app" : "landing")}
        onLogIn={() => setStage("login")}
        signedInEmail={user?.email}
      />
    );
  }

  if (!user) return null;

  const scheduledCount = schedule.filter((s) => s.status === "scheduled" || s.status === "due").length;

  return (
    <div className="flex h-screen bg-paper">
      <Rail
        view={view}
        onChange={setView}
        counts={{ messages: drafts.length, calendar: scheduledCount, tracker: records.length }}
        user={user}
        onSignOut={() => void signOut()}
        onHome={() => setStage("landing")}
      />
      <div className="fixed right-3 top-3 z-40 md:hidden">
        <AccountMenu user={user} placement="corner" onProfile={() => setView("profile")} onSignOut={() => void signOut()} />
      </div>
      <main className="min-w-0 flex-1 overflow-hidden max-md:pb-16">
        <AnimatePresence mode="wait">
          <motion.div
            key={ranking ? "ranking" : view}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: easeOut }}
            className="mx-auto h-full w-full max-w-[1560px]"
          >
            {ranking ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
                <WorkingDots className="text-accent" />
                <h1 className="display text-[36px]">Finding your people</h1>
                <p className="text-[15px] text-muted">Ranking founders by what you share…</p>
              </div>
            ) : view === "people" && !profileReady(profile) ? (
              <ProfileChecklist
                profile={profile}
                rereading={rereading}
                onFillProfile={() => setView("profile")}
                onUploadAgain={() => setStage("onboarding")}
                onReread={profile.rawCvText ? () => void rereadResume() : null}
              />
            ) : view === "people" ? (
              <PeopleView
                firstName={firstName(profile.fullName || user.fullName)}
                targetRole={profile.targetRole}
                refreshKey={profileVersion}
                selectedIds={selectedIds}
                draftCount={drafts.length}
                onSelectedChange={setSelectedIds}
                onGenerate={(ids) => void generate(ids)}
                onOpenDrafts={() => setView("messages")}
                onLoaded={cacheFounders}
                onVerified={markVerified}
              />
            ) : view === "messages" ? (
              <MessagesView
                drafts={drafts}
                founders={cachedFounders}
                profile={profile}
                testEmail={user.email}
                index={draftIndex}
                attachMode={attachMode}
                onAttachModeChange={changeAttachMode}
                onIndexChange={setDraftIndex}
                onDraftChange={(id, patch) => setDrafts((ds) => ds.map((d) => (d.founderId === id ? { ...d, ...patch } : d)))}
                onRegenerate={async (id, tone, mode) => {
                  const entry = await draftFor(id, tone, mode).catch(() => null);
                  if (entry) setDrafts((ds) => ds.map((d) => (d.founderId === id ? entry : d)));
                }}
                onDelete={(id) => {
                  setDrafts((ds) => ds.filter((d) => d.founderId !== id));
                  setDraftIndex((i) => Math.max(0, Math.min(i, drafts.length - 2)));
                }}
                onSendTest={sendTest}
                onOpenedInMailClient={(id) => {
                  const entry = drafts.find((d) => d.founderId === id);
                  if (entry) upsertRecord(id, entry, "mail-client");
                }}
                onSchedule={(ids) => setScheduleTargets(ids)}
                onVerified={markVerified}
                onGoPeople={() => setView("people")}
              />
            ) : view === "calendar" ? (
              <CalendarView
                items={schedule}
                records={records}
                testEmail={user.email}
                onReschedule={(id, sendAt) => patchSchedule({ id, sendAt })}
                onCancel={(id) => patchSchedule({ id, status: "cancelled" })}
                onOpenDraft={openDraft}
                onGoMessages={() => setView("messages")}
              />
            ) : view === "tracker" ? (
              <TrackerView
                records={records}
                onUpdate={(id, patch) => {
                  setRecords((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
                  void api("/api/outreach", { method: "PATCH", body: JSON.stringify({ id, patch }) });
                }}
                onDelete={(id) => {
                  setRecords((rs) => rs.filter((r) => r.id !== id));
                  void api(`/api/outreach?id=${encodeURIComponent(id)}`, { method: "DELETE" });
                }}
                onOpenDraft={openDraft}
                onGoPeople={() => setView("people")}
              />
            ) : view === "alerts" ? (
              <JobAlertsView />
            ) : (
              <div className="scroll-thin h-full overflow-y-auto pb-24 md:pb-10">
                <header className="sky-soft flex flex-wrap items-center justify-between gap-3 px-4 pb-5 pr-16 pt-6 sm:gap-4 sm:px-8 md:pr-8">
                  <div>
                    <h1 className="display text-[28px] sm:text-[34px]">Your profile</h1>
                    <p className="mt-1 text-[15px] text-muted">Rankings and drafts update as you edit. Signed in as {user.email}.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {profile.rawCvText && (
                      <button type="button" className="btn btn-secondary" onClick={() => void rereadResume()} disabled={rereading}>
                        {rereading ? <WorkingDots className="text-accent" /> : <RefreshCw className="h-4 w-4" />} Re-read my resume
                      </button>
                    )}
                    <button type="button" className="btn btn-secondary" onClick={() => setStage("onboarding")}>
                      <Upload className="h-4 w-4" /> New resume
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => void signOut()}>
                      <LogOut className="h-4 w-4" /> Log out
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => void signOut(true)}>
                      Log out everywhere
                    </button>
                  </div>
                </header>
                <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-4 sm:px-8 lg:grid-cols-[1.3fr_1fr]">
                  <section className="card p-5 sm:p-7">
                    <h2 className="mb-5 text-[22px]">About you</h2>
                    <FactsEditor profile={profile} onChange={setProfile} />
                  </section>
                  <div className="space-y-6">
                    <section className="card p-5 sm:p-7">
                      <h2 className="mb-5 text-[22px]">Role</h2>
                      <RolePicker profile={profile} onChange={setProfile} />
                    </section>
                    <section className="card p-5 sm:p-7">
                      <h2 className="mb-5 text-[22px]">Where</h2>
                      <PlacePicker profile={profile} onChange={setProfile} />
                    </section>
                    <section className="card p-5 sm:p-7">
                      <h2 className="mb-2 text-[22px]">Your CV file</h2>
                      <p className="text-[14px] text-muted">Kept only in this browser, used when you choose “Attach CV”.</p>
                      <div className="mt-4 flex items-center gap-3">
                        {cv ? (
                          <>
                            <span className="chip chip-accent"><Paperclip className="h-3.5 w-3.5" /> {cv.name}</span>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void clearCv().then(() => setCv(null))}>Remove</button>
                          </>
                        ) : (
                          <span className="text-[14px] text-muted">No PDF saved on this device.</span>
                        )}
                      </div>
                    </section>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {gen && <GenerateModal total={gen.total} done={gen.done} currentName={gen.current} onCancel={() => (cancelGen.current = true)} />}
      {scheduleTargets && (
        <ScheduleSheet
          targets={scheduleTargets.map((id) => ({ founderId: id, name: founderCache[id]?.name ?? "this founder" }))}
          onClose={() => setScheduleTargets(null)}
          onConfirm={confirmSchedule}
        />
      )}
    </div>
  );
}
