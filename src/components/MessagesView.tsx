"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, CalendarClock, ChevronDown, Link2, Lock, Mail, Paperclip, Send, Sparkles, Trash2 } from "lucide-react";
import { loadCv, saveCv, StoredCv } from "@/lib/cv-store";
import { contactStatusLine, describeContactEvidence } from "@/lib/email-verifier";
import { auditEmailDraft } from "@/lib/email-generator";
import { DraftProvenanceItem, EmailTone, RankedFounder, UserBackground } from "@/types/outreach";
import { PersonPanel, evidenceChipClass } from "./PersonPanel";
import { WorkingDots, cn } from "./ui";

export interface DraftEntry {
  founderId: string;
  toEmail?: string;
  subject: string;
  body: string;
  tone: EmailTone;
  generatedBy: string;
  note?: string;
  provenance: DraftProvenanceItem[];
}

export type AttachMode = "link" | "cv";

export type SendOutcome =
  | { kind: "delivered"; to: string }
  | { kind: "no-service"; to: string }
  | { kind: "error"; message: string };

interface MessagesViewProps {
  drafts: DraftEntry[];
  founders: RankedFounder[];
  profile: UserBackground;
  /** Test copies always go to the account's sign-in email. */
  testEmail: string;
  index: number;
  attachMode: AttachMode;
  onAttachModeChange: (m: AttachMode) => void;
  onIndexChange: (i: number) => void;
  onDraftChange: (founderId: string, patch: Partial<DraftEntry>) => void;
  onRegenerate: (founderId: string, tone: EmailTone, mode: "ai" | "template") => Promise<void>;
  onDelete: (founderId: string) => void;
  onSendTest: (founderId: string, attachCv: boolean) => Promise<SendOutcome>;
  onOpenedInMailClient: (founderId: string) => void;
  onSchedule: (founderIds: string[]) => void;
  onGoPeople: () => void;
  onVerified?: (founderId: string, v: NonNullable<RankedFounder["verification"]>) => void;
}

const TONES: { id: EmailTone; label: string }[] = [
  { id: "direct-builder", label: "Standard" },
  { id: "shared-roots", label: "Connection first" },
  { id: "product-thesis", label: "Product first" },
];

const gmailUrl = (to: string, s: string, b: string) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(`[Test] ${s}`)}&body=${encodeURIComponent(b)}`;
const mailtoUrl = (to: string, s: string, b: string) =>
  `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(`[Test] ${s}`)}&body=${encodeURIComponent(b)}`;

export function MessagesView(props: MessagesViewProps) {
  const { drafts, founders, profile, index, attachMode } = props;
  const [busy, setBusy] = useState<null | "ai" | "tone" | "send">(null);
  const [outcome, setOutcome] = useState<SendOutcome | null>(null);
  const [showWhy, setShowWhy] = useState(false);
  const [cv, setCv] = useState<StoredCv | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const currentBody = drafts[Math.min(index, drafts.length - 1)]?.body;

  useEffect(() => {
    void loadCv().then(setCv);
  }, []);

  // The body grows with its text; the middle section scrolls, so the actions never get pushed off-screen.
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [currentBody, index]);

  if (drafts.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
        <motion.span
          animate={{ y: [0, -8, 0] }}
          transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
          className="flex h-20 w-20 items-center justify-center rounded-full bg-accent-soft text-accent"
        >
          <Mail className="h-9 w-9" />
        </motion.span>
        <h1 className="display text-[36px]">No drafts yet</h1>
        <p className="max-w-[38ch] text-[16px] text-muted">Pick a few people and hit “Write emails”. They land here for you to review.</p>
        <button type="button" className="btn btn-primary btn-lg mt-2" onClick={props.onGoPeople}>
          Find people
        </button>
      </div>
    );
  }

  const i = Math.min(index, drafts.length - 1);
  const draft = drafts[i];
  const founder = founders.find((f) => f.id === draft.founderId);
  if (!founder) return null;
  const { wordCount, spamWarnings } = auditEmailDraft(draft.subject, draft.body);
  const evidence = describeContactEvidence(founder);
  const to = draft.toEmail || founder.safeDemoEmail;
  const testTo = props.testEmail;

  function go(delta: number) {
    setOutcome(null);
    setShowWhy(false);
    props.onIndexChange(Math.max(0, Math.min(drafts.length - 1, i + delta)));
  }

  async function regenerate(tone: EmailTone, mode: "ai" | "template") {
    setBusy(mode === "ai" ? "ai" : "tone");
    try {
      await props.onRegenerate(draft.founderId, tone, mode);
    } finally {
      setBusy(null);
    }
  }

  async function sendTest() {
    setBusy("send");
    setOutcome(null);
    try {
      setOutcome(await props.onSendTest(draft.founderId, attachMode === "cv" && Boolean(cv)));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <header className="sky-soft flex flex-wrap items-center justify-between gap-3 px-4 pb-4 pr-16 pt-6 sm:gap-4 sm:px-8 md:pr-8">
        <div>
          <h1 className="display text-[28px] sm:text-[34px]">Messages</h1>
          <p className="mt-1 text-[15px] text-muted">Read it, tweak it, test it, then schedule.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-1 sm:flex" aria-hidden="true">
            {drafts.slice(0, 12).map((d, k) => (
              <motion.span
                key={d.founderId}
                className="h-2 rounded-full"
                animate={{ width: k === i ? 22 : 8, background: k === i ? "var(--accent)" : "var(--rule-2)" }}
              />
            ))}
          </div>
          <span className="chip tabular">
            {i + 1} of {drafts.length}
          </span>
          <button type="button" className="btn btn-secondary" onClick={() => props.onSchedule(drafts.map((d) => d.founderId))}>
            <CalendarClock className="h-4 w-4" /> Schedule all
          </button>
        </div>
      </header>

      <div className="scroll-thin grid min-h-0 flex-1 gap-5 overflow-y-auto px-4 pb-3 pt-2 sm:px-8 md:pb-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[minmax(0,1fr)_400px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={draft.founderId}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
            className="card flex flex-col max-lg:overflow-visible lg:h-full lg:min-h-0 lg:overflow-hidden"
          >
            <div className="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-rule px-4 py-3.5 text-[14.5px] sm:px-6">
              <span className="w-12 font-semibold text-muted sm:w-16">To</span>
              <span className="font-semibold">{founder.name}</span>
              <span className="text-muted">&lt;{to}&gt;</span>
              <span className={cn("chip", evidenceChipClass(evidence.level))} title={contactStatusLine(evidence.level)}>
                {evidence.label}
              </span>
              <span className="ml-auto inline-flex items-center gap-1.5 text-[12.5px] text-faint" title="The assignment forbids emailing real founders.">
                <Lock className="h-3.5 w-3.5" /> Test copies only
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2.5 border-b border-rule px-4 py-2.5 sm:px-6">
              <label htmlFor="subject" className="w-12 text-[14.5px] font-semibold text-muted sm:w-16">
                Subject
              </label>
              <input
                id="subject"
                className="h-10 flex-1 bg-transparent font-display text-[18px] font-bold tracking-[-0.02em] outline-none"
                value={draft.subject}
                onChange={(e) => props.onDraftChange(draft.founderId, { subject: e.target.value })}
              />
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2.5 border-b border-rule bg-[#f7faff] px-5 py-2.5">
              <div className="segmented" role="group" aria-label="Structure">
                {TONES.map((t) => (
                  <button key={t.id} type="button" aria-pressed={draft.tone === t.id} disabled={busy !== null} onClick={() => void regenerate(t.id, "template")}>
                    {t.label}
                  </button>
                ))}
              </div>
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy !== null} onClick={() => void regenerate(draft.tone, "ai")}>
                {busy === "ai" ? <WorkingDots className="text-accent" /> : <Sparkles className="h-4 w-4 text-accent" />} Rewrite with AI
              </button>
              <span className={cn("ml-auto text-[13px] font-semibold tabular", wordCount > 140 ? "text-peach" : "text-muted")}>{wordCount} words</span>
            </div>

            {/* Middle: the only part that scrolls on desktop */}
            <div className="scroll-thin flex flex-col lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            <textarea
              ref={bodyRef}
              aria-label="Email body"
              rows={8}
              className="min-h-[220px] w-full shrink-0 resize-none overflow-hidden bg-transparent px-4 py-5 text-[16px] leading-[1.75] outline-none sm:px-6"
              value={draft.body}
              onChange={(e) => props.onDraftChange(draft.founderId, { body: e.target.value })}
            />

            {(spamWarnings.length > 0 || draft.note) && (
              <div className="flex flex-wrap gap-2 px-6 pb-3">
                {draft.note && <span className="chip">{draft.note}</span>}
                {spamWarnings.map((w) => (
                  <span key={w} className="chip chip-peach">
                    {w}
                  </span>
                ))}
              </div>
            )}

            {/* Attachment: CV from this browser, or a portfolio link in the body */}
            <div className="flex flex-wrap items-center gap-3 border-t border-rule px-6 py-3">
              <div className="segmented" role="group" aria-label="What to include">
                <button type="button" aria-pressed={attachMode === "link"} onClick={() => props.onAttachModeChange("link")}>
                  <Link2 className="mr-1 inline h-3.5 w-3.5" /> Portfolio link
                </button>
                <button type="button" aria-pressed={attachMode === "cv"} onClick={() => props.onAttachModeChange("cv")}>
                  <Paperclip className="mr-1 inline h-3.5 w-3.5" /> Attach CV
                </button>
              </div>
              {attachMode === "cv" ? (
                cv ? (
                  <span className="chip chip-accent">
                    <Paperclip className="h-3.5 w-3.5" /> {cv.name} · {Math.round(cv.size / 1024)} KB
                  </span>
                ) : (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>
                    Re-attach your CV (PDF)
                  </button>
                )
              ) : profile.portfolioUrl ? (
                <span className="text-[13px] text-muted">Link added above your sign-off.</span>
              ) : (
                <span className="text-[13px] text-peach">Add a portfolio link in Profile.</span>
              )}
              <span className="text-[12.5px] text-faint">Short + link usually beats an attachment for cold emails.</span>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    await saveCv(f);
                    setCv(await loadCv());
                  }
                }}
              />
            </div>

            <div className="border-t border-rule px-6 py-3">
              <button type="button" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink" aria-expanded={showWhy} onClick={() => setShowWhy((v) => !v)}>
                <ChevronDown className={cn("h-4 w-4 transition-transform", showWhy && "rotate-180")} />
                Where each line comes from
              </button>
              <AnimatePresence>
                {showWhy && (
                  <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="mt-3 space-y-2 overflow-hidden text-[13.5px]">
                    {draft.provenance.map((p, k) => (
                      <li key={k} className="rounded-[var(--r-sm)] bg-paper px-4 py-2.5">
                        <div className="text-ink-2">“{p.sentence}”</div>
                        <div className="mt-1 text-muted">
                          {p.userFact !== "—" && <>From you: {p.userFact.replace(/\.$/, "")}. </>}
                          {p.founderFact !== "—" && <>From them: {p.founderFact.replace(/\.$/, "")}.</>}
                        </div>
                      </li>
                    ))}
                    {draft.generatedBy.startsWith("AI") && (
                      <li className="text-muted">These are the facts the AI was given. It can still overstate, so compare.</li>
                    )}
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
            </div>

            <AnimatePresence>
              {outcome && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  role="status"
                  className={cn(
                    "shrink-0 overflow-hidden border-t border-rule px-6 py-3.5 text-[14.5px]",
                    outcome.kind === "delivered" && "bg-[var(--mint-soft)]",
                    outcome.kind === "error" && "bg-[var(--rose-soft)]",
                    outcome.kind === "no-service" && "bg-[var(--peach-soft)]"
                  )}
                >
                  {outcome.kind === "delivered" && <b>🎉 Test sent to {outcome.to}. Check your inbox.</b>}
                  {outcome.kind === "error" && <span className="text-rose">{outcome.message}</span>}
                  {outcome.kind === "no-service" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mr-1">No email service is set up on this server yet, so send the test from your own mail:</span>
                      <a className="btn btn-secondary btn-sm" href={gmailUrl(outcome.to, draft.subject, draft.body)} target="_blank" rel="noreferrer" onClick={() => props.onOpenedInMailClient(draft.founderId)}>
                        Open in Gmail
                      </a>
                      <a className="btn btn-secondary btn-sm" href={mailtoUrl(outcome.to, draft.subject, draft.body)} onClick={() => props.onOpenedInMailClient(draft.founderId)}>
                        Mail app
                      </a>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="sticky bottom-0 z-10 flex shrink-0 flex-wrap items-center gap-2 rounded-b-[var(--r-lg)] border-t border-rule bg-surface px-3 py-3 shadow-[0_-8px_20px_-14px_rgb(15_26_46/0.25)] sm:px-4">
              <button type="button" className="icon-btn" aria-label="Delete draft" title="Delete draft" onClick={() => { setOutcome(null); props.onDelete(draft.founderId); }}>
                <Trash2 className="h-[18px] w-[18px]" />
              </button>
              <span className="hidden text-[12.5px] text-faint sm:inline">Saves as you type</span>
              <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
                <button type="button" className="icon-btn" aria-label="Previous draft" disabled={i === 0} onClick={() => go(-1)}>
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button type="button" className="icon-btn" aria-label="Next draft" disabled={i === drafts.length - 1} onClick={() => go(1)}>
                  <ArrowRight className="h-5 w-5" />
                </button>
                <button type="button" className="btn btn-secondary max-sm:px-3" aria-label="Schedule" onClick={() => props.onSchedule([draft.founderId])}>
                  <CalendarClock className="h-4 w-4" /> <span className="max-sm:hidden">Schedule</span>
                </button>
                <button type="button" className="btn btn-primary" disabled={!testTo || busy !== null} title={testTo ? `Sends to ${testTo}` : "Add your email in Profile"} onClick={() => void sendTest()}>
                  {busy === "send" ? <WorkingDots /> : <Send className="h-4 w-4" />} <span className="max-sm:hidden">Send me a test</span><span className="sm:hidden">Test</span>
                </button>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="card scroll-thin h-fit overflow-hidden lg:h-full lg:min-h-0 lg:overflow-y-auto">
          <PersonPanel key={founder.id} founder={founder} revealedEmail={draft.toEmail} onVerified={props.onVerified} />
        </div>
      </div>
    </div>
  );
}
