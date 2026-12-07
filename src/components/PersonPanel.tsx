"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Briefcase, ExternalLink, GraduationCap, Linkedin, Lock, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { contactStatusLine, describeContactEvidence } from "@/lib/email-verifier";
import { RankedFounder, RelevanceFactor } from "@/types/outreach";
import { SECTOR_EMOJI } from "./ProfileEditor";
import { Avatar, MatchRing, WorkingDots, cn } from "./ui";

interface DnsResult {
  resolved: boolean;
  provider: string;
  hasDmarc: boolean;
  dmarcPolicy: string | null;
}

type Verification = NonNullable<RankedFounder["verification"]>;

export function linkedInSearchUrl(f: RankedFounder) {
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
    `${f.name.replace(/^Dr\.\s+/, "")} ${f.startupName}`
  )}`;
}

export function evidenceChipClass(level: string) {
  if (level === "verified" || level === "seen") return "chip-mint";
  if (level === "invalid") return "chip-rose";
  if (level === "format-confirmed") return "chip-accent";
  return "chip-peach";
}



const BACKGROUND_WHY = /alum|alumni|^Ex-/;

/** Is a real mailbox verifier connected? Asked once per page load, shared by every panel. */
let verifierPromise: Promise<boolean> | null = null;
function useVerifierConnected() {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    verifierPromise ??= fetch("/api/verify-email", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : { method: "mx-only" }))
      .then((d: unknown) => { const m = (d as { method?: string }).method; return Boolean(m && m !== "mx-only"); })
      .catch(() => false);
    void verifierPromise.then(setConnected);
  }, []);
  return connected;
}

function SectionTitle({ icon: Icon, children }: { icon?: typeof Mail; children: React.ReactNode }) {
  return (
    <h3 className="mb-3 flex items-center gap-1.5 font-sans text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">
      {Icon && <Icon className="h-3.5 w-3.5" />}
      {children}
    </h3>
  );
}

/* ------------------------------------------------------------------ blocks */

function Header({ founder, compact }: { founder: RankedFounder; compact: boolean }) {
  return (
    <div className={cn("flex items-start gap-4", compact ? "px-6 pb-5 pt-6" : "")}>
      <Avatar name={founder.name} size={compact ? 56 : 64} />
      <div className="min-w-0 flex-1">
        <div className={cn("font-display font-bold leading-tight tracking-[-0.03em]", compact ? "text-[22px]" : "text-[26px]")}>{founder.name}</div>
        <div className="mt-0.5 text-ink-2">
          {founder.role} · <b>{founder.startupName}</b>
        </div>
        <div className="mt-0.5 text-[13px] text-muted">
          {founder.city} · {founder.stage} · {founder.teamSizeEstimate} people
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <a className="btn btn-secondary btn-sm" href={linkedInSearchUrl(founder)} target="_blank" rel="noreferrer">
            <Linkedin className="h-4 w-4" /> LinkedIn
          </a>
          <a className="btn btn-secondary btn-sm" href={founder.website} target="_blank" rel="noreferrer">
            <ExternalLink className="h-4 w-4" /> {founder.domain}
          </a>
        </div>
      </div>
      <div className="flex flex-col items-center gap-1">
        <MatchRing score={founder.match.totalScore} size={compact ? 52 : 64} />
        {!compact && <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Fit</span>}
      </div>
    </div>
  );
}

function FactorBar({ f, delay }: { f: RelevanceFactor; delay: number }) {
  return (
    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-2">
      <motion.div
        className="h-full rounded-full"
        style={{ background: f.key === "background" ? "var(--accent-2)" : "linear-gradient(90deg, var(--sky-2), var(--accent))" }}
        initial={{ width: 0 }}
        animate={{ width: `${(f.score / f.max) * 100}%` }}
        transition={{ duration: 0.6, delay }}
      />
    </div>
  );
}

/** Narrow list (Messages sidebar) or a 2-column grid of tiles (popup). */
function Relevance({ founder, tiles }: { founder: RankedFounder; tiles: boolean }) {
  const factors = founder.match.factors ?? [];
  if (!tiles) {
    return (
      <ul className="space-y-3">
        {factors.map((f, k) => (
          <motion.li key={f.key} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: k * 0.05 }}>
            <div className="flex items-center justify-between gap-3">
              <span className={cn("text-[13.5px] font-semibold", f.score === 0 && "text-muted")}>{f.label}</span>
              <span className="text-[12px] font-semibold text-muted tabular">{f.score}/{f.max}</span>
            </div>
            <FactorBar f={f} delay={0.1 + k * 0.05} />
            <p className="mt-1 text-[12.5px] text-muted">{f.detail}</p>
          </motion.li>
        ))}
      </ul>
    );
  }
  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      {factors.map((f, k) => (
        <motion.div
          key={f.key}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 + k * 0.04 }}
          className={cn("rounded-[var(--r-md)] p-3.5", f.score === 0 ? "bg-paper" : "bg-[#f7faff] ring-1 ring-rule")}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className={cn("text-[13.5px] font-semibold", f.score === 0 && "text-muted")}>{f.label}</span>
            <span className="font-display text-[15px] font-bold tabular">
              {f.score}
              <span className="text-[11px] font-semibold text-faint">/{f.max}</span>
            </span>
          </div>
          <FactorBar f={f} delay={0.15 + k * 0.04} />
          <p className="mt-2 text-[12.5px] leading-snug text-muted">{f.detail}</p>
        </motion.div>
      ))}
    </div>
  );
}

function About({ founder }: { founder: RankedFounder }) {
  return (
    <>
      <p className="leading-relaxed text-ink-2">{founder.oneLiner}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className="chip">{SECTOR_EMOJI[founder.sector]} {founder.sector}</span>
        <span className="chip">{founder.stage}</span>
        <span className="chip">{founder.teamSizeEstimate} people</span>
        <span className="chip">{founder.city}</span>
      </div>
    </>
  );
}

function Experience({ founder }: { founder: RankedFounder }) {
  return (
    <ol className="relative space-y-3 pl-5">
      <span className="absolute bottom-1 left-[4px] top-2 w-px bg-rule-2" aria-hidden="true" />
      <li className="relative">
        <span className="absolute -left-5 top-1.5 h-[9px] w-[9px] rounded-full bg-accent ring-4 ring-accent-soft" aria-hidden="true" />
        <div className="font-semibold">{founder.role}</div>
        <div className="text-[13px] text-muted">{founder.startupName} · now</div>
      </li>
      {founder.pastCompanies.map((c) => (
        <li key={c} className="relative">
          <span className="absolute -left-5 top-1.5 h-[9px] w-[9px] rounded-full bg-rule-2" aria-hidden="true" />
          <div className="font-semibold">{c}</div>
        </li>
      ))}
    </ol>
  );
}

function Education({ founder }: { founder: RankedFounder }) {
  if (!founder.education.length) return <p className="text-[13px] text-muted">Not listed.</p>;
  return (
    <ul className="space-y-1.5">
      {founder.education.map((e) => (
        <li key={e}>{e}</li>
      ))}
    </ul>
  );
}

function EmailBlock({
  founder,
  revealedEmail,
  onVerified,
}: {
  founder: RankedFounder;
  revealedEmail?: string;
  onVerified?: (founderId: string, v: Verification) => void;
}) {
  const [dns, setDns] = useState<DnsResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [live, setLive] = useState<Verification | undefined>(founder.verification);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const verifierConnected = useVerifierConnected();
  const evidence = describeContactEvidence({ ...founder, verification: live });
  const email = revealedEmail || founder.safeDemoEmail;

  async function verifyMailbox() {
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await fetch("/api/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ founderId: founder.id }),
      });
      const data = (await res.json()) as { verification?: Verification; error?: string };
      if (!res.ok || !data.verification) {
        setVerifyError(data.error || "Couldn't check right now.");
        return;
      }
      setLive(data.verification);
      onVerified?.(founder.id, data.verification);
    } catch {
      setVerifyError("Connection hiccup.");
    } finally {
      setVerifying(false);
    }
  }

  async function checkDomain() {
    setChecking(true);
    try {
      const res = await fetch(`/api/verify-domain?domain=${encodeURIComponent(founder.domain)}`);
      if (res.ok) setDns((await res.json()) as DnsResult);
    } finally {
      setChecking(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="break-all font-semibold">{email}</span>
        <span className={cn("chip", evidenceChipClass(evidence.level))}>{evidence.label}</span>
      </div>
      {!revealedEmail && founder.emailMasked && (
        <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-muted">
          <Lock className="h-3.5 w-3.5" /> Full address unlocks when you write to them.
        </p>
      )}
      <p className="mt-1.5 text-[13px] text-muted">{contactStatusLine(evidence.level)}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {/* Only offered when a real mailbox verifier is connected; otherwise it would only re-check DNS. */}
        {verifierConnected && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void verifyMailbox()} disabled={verifying}>
            {verifying ? <WorkingDots className="text-accent" /> : <ShieldCheck className="h-4 w-4" />}
            {live && live.method !== "mx-only" ? "Re-check mailbox" : "Verify mailbox"}
          </button>
        )}
        {dns ? null : (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void checkDomain()} disabled={checking}>
            {checking ? <WorkingDots /> : null} Check domain setup
          </button>
        )}
        {verifyError && <span className="text-[12.5px] text-rose">{verifyError}</span>}
      </div>
      {dns && (
        <p className="mt-2 flex items-center gap-1.5 text-[13px] text-ink-2">
          <ShieldCheck className="h-4 w-4 text-mint" />
          {dns.resolved
            ? `${founder.domain} receives mail via ${dns.provider}${dns.hasDmarc ? `, DMARC ${dns.dmarcPolicy}` : ""}.`
            : `${founder.domain} has no mail server records.`}
        </p>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ layouts */

/** Defined at module level so React never remounts its children (keeps verify results). */
function PanelSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-rule px-6 py-5">
      <SectionTitle>{title}</SectionTitle>
      {children}
    </section>
  );
}

interface PersonPanelProps {
  founder: RankedFounder;
  revealedEmail?: string;
  onVerified?: (founderId: string, v: Verification) => void;
  /** "panel" = narrow single column (Messages). "modal" = header + two columns (People popup). */
  layout?: "panel" | "modal";
}

/** Everything we know about one founder, and exactly how sure we are about their email. */
export function PersonPanel({ founder, revealedEmail, onVerified, layout = "panel" }: PersonPanelProps) {
  if (layout === "panel") {
    return (
      <div className="text-[14.5px]">
        <Header founder={founder} compact />
        <PanelSection title="Why they're relevant">
          <Relevance founder={founder} tiles={false} />
        </PanelSection>
        <PanelSection title={`About ${founder.startupName}`}>
          <About founder={founder} />
        </PanelSection>
        <PanelSection title="Experience">
          <Experience founder={founder} />
        </PanelSection>
        <PanelSection title="Education">
          <Education founder={founder} />
        </PanelSection>
        <PanelSection title="Email">
          <EmailBlock founder={founder} revealedEmail={revealedEmail} onVerified={onVerified} />
        </PanelSection>
      </div>
    );
  }

  const why = founder.match.why ?? [];
  return (
    <div className="text-[14.5px]">
      <div className="sky-soft border-b border-rule px-5 pb-5 pt-5 sm:px-8">
        <Header founder={founder} compact={false} />
        {why.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-accent" />
            {why.map((w) => (
              <span key={w} className={cn("chip", BACKGROUND_WHY.test(w) ? "chip-accent" : "bg-surface ring-1 ring-rule")}>
                {w}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="space-y-6 px-5 py-6 sm:px-8">
        {/* 1. Who they are */}
        <div className="grid gap-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <section className="min-w-0">
            <SectionTitle>About {founder.startupName}</SectionTitle>
            <About founder={founder} />
          </section>
          <section className="min-w-0">
            <SectionTitle icon={Briefcase}>Experience</SectionTitle>
            <Experience founder={founder} />
          </section>
          <section className="min-w-0">
            <SectionTitle icon={GraduationCap}>Education</SectionTitle>
            <Education founder={founder} />
          </section>
        </div>

        {/* 2. How to reach them */}
        <section className="min-w-0 rounded-[var(--r-md)] bg-paper p-4 ring-1 ring-rule sm:p-5">
          <SectionTitle icon={Mail}>Email</SectionTitle>
          <EmailBlock founder={founder} revealedEmail={revealedEmail} onVerified={onVerified} />
        </section>

        {/* 3. Why they're relevant to you */}
        <section className="min-w-0">
          <SectionTitle icon={Sparkles}>Why they're relevant to you</SectionTitle>
          <FitBreakdown founder={founder} />
        </section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ fit chart */

const FACTOR_COLORS: Record<string, string> = {
  role: "#1f66d6",
  stack: "#5a9ff2",
  background: "#6a4cf5",
  interest: "#18a56a",
  stage: "#ff9a62",
  location: "#94a3b8",
};

/** Donut: each factor's points as a slice of the 100-point fit; the rest is the grey gap. */
function FitDonut({ founder, size = 176 }: { founder: RankedFounder; size?: number }) {
  const factors = (founder.match.factors ?? []).filter((f) => f.score > 0);
  const stroke = 22;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = 2; // px between slices
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--paper-2)" strokeWidth={stroke} />
        {factors.map((f, k) => {
          const len = (f.score / 100) * c;
          const dash = Math.max(0, len - gap);
          const el = (
            <motion.circle
              key={f.key}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={FACTOR_COLORS[f.key]}
              strokeWidth={stroke}
              strokeDasharray={`${dash} ${c}`}
              initial={{ strokeDashoffset: c, opacity: 0 }}
              animate={{ strokeDashoffset: -offset, opacity: 1 }}
              transition={{ duration: 0.7, delay: 0.1 + k * 0.08, ease: [0.16, 1, 0.3, 1] }}
            />
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="display text-[40px] leading-none">{founder.match.totalScore}</span>
        <span className="mt-1 text-[12px] font-semibold text-muted">out of 100</span>
      </div>
    </div>
  );
}

function FitBreakdown({ founder }: { founder: RankedFounder }) {
  const factors = founder.match.factors ?? [];
  return (
    <div className="grid items-center gap-6 rounded-[var(--r-lg)] bg-[#f7faff] p-5 ring-1 ring-rule md:grid-cols-[auto_1fr] sm:p-6">
      <div className="flex justify-center">
        <FitDonut founder={founder} />
      </div>
      <ul className="grid min-w-0 gap-x-6 gap-y-4 sm:grid-cols-2">
        {factors.map((f, k) => (
          <motion.li
            key={f.key}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 + k * 0.05 }}
            className="min-w-0"
          >
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: FACTOR_COLORS[f.key], opacity: f.score ? 1 : 0.35 }} />
              <span className={cn("text-[13.5px] font-semibold", !f.score && "text-muted")}>{f.label}</span>
              <span className="ml-auto font-display text-[14px] font-bold tabular">
                {f.score}
                <span className="text-[11px] font-semibold text-faint">/{f.max}</span>
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-2">
              <motion.div
                className="h-full rounded-full"
                style={{ background: FACTOR_COLORS[f.key] }}
                initial={{ width: 0 }}
                animate={{ width: `${(f.score / f.max) * 100}%` }}
                transition={{ duration: 0.6, delay: 0.2 + k * 0.05 }}
              />
            </div>
            <p className="mt-1.5 text-[12.5px] leading-snug text-muted">{f.detail}</p>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
