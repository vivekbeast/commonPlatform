"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Bell, BellRing, Building2, Check, EyeOff, Inbox, Lock, Mail, Search, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { cn, easeOut } from "./ui";

/**
 * "Coming soon" page for inbox-powered discovery. Nothing here reads mail yet; the
 * example data is labelled as an example. It explains the value and the permission
 * boundaries so users know exactly what they'd be agreeing to.
 */

const PIPELINE = [
  { icon: Mail, title: "Job alert arrives", body: "“5 new Full Stack roles at startups in Bengaluru” from a job board." },
  { icon: Building2, title: "Companies pulled out", body: "Startup names and career links. Agencies and big corps filtered away." },
  { icon: Search, title: "Founders found", body: "Same public-source pipeline as today: website, GitHub, email format checks." },
  { icon: UserRound, title: "Ranked for you", body: "Added to People with an “actively hiring” badge, ranked by what you share." },
];

const BENEFITS = [
  { stat: "Every", label: "alert becomes a lead", note: "Startups from your own alerts join your list instead of sitting unread." },
  { stat: "Now", label: "hiring signal", note: "A company in this week's alerts is hiring now, not last year." },
  { stat: "Zero", label: "extra work", note: "Keep subscribing to alerts. We do the reading." },
];

const PROMISES = [
  { icon: Lock, text: "Read-only. We can never send, delete or change your mail." },
  { icon: EyeOff, text: "Only messages from job boards you approve (Glassdoor, Wellfound, LinkedIn alerts…)." },
  { icon: Trash2, text: "We keep company names and links, then throw the email away." },
  { icon: ShieldCheck, text: "Your inbox data stays yours: never used for anyone else's matches." },
];

const EXAMPLE = [
  { company: "A Series A fintech", from: "Wellfound", role: "Full Stack Engineer", kind: "Startup" },
  { company: "A seed AI agents startup", from: "Glassdoor", role: "Founding Engineer", kind: "Startup" },
  { company: "A staffing agency", from: "LinkedIn alert", role: "Software Developer", kind: "Filtered out" },
];

export function JobAlertsView() {
  const [notify, setNotify] = useState(false);
  const [stage, setStage] = useState(0);
  useEffect(() => {
    setNotify(localStorage.getItem("cg_alerts_notify") === "1");
    const t = setInterval(() => setStage((s) => (s + 1) % (PIPELINE.length + 1)), 1400);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="scroll-thin h-full overflow-y-auto pb-24 md:pb-10">
      <section className="sky mx-4 mt-16 overflow-hidden rounded-[var(--r-xl)] px-6 py-9 text-white sm:mx-8 sm:px-8 sm:py-10 md:mt-6">
        <span className="chip chip-glass">Coming soon</span>
        <h1 className="display mt-4 max-w-[18ch] text-[44px] sm:text-[60px]" style={{ textShadow: "0 2px 24px rgb(31 102 214 / 0.25)" }}>
          Your job alerts, turned into founders to meet.
        </h1>
        <p className="mt-4 max-w-[56ch] text-[17px] text-[#21406f]">
          You already get dozens of job-alert emails a week. Connect Gmail once and every startup in them shows up in People,
          with its founders found and ranked against your resume.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-white btn-lg" style={{ opacity: 0.75 }} disabled title="Not live yet">
            <Inbox className="h-5 w-5" /> Connect Gmail · soon
          </button>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            aria-pressed={notify}
            onClick={() => {
              const next = !notify;
              setNotify(next);
              localStorage.setItem("cg_alerts_notify", next ? "1" : "0");
            }}
          >
            {notify ? <BellRing className="h-5 w-5" /> : <Bell className="h-5 w-5" />} {notify ? "We'll tell you" : "Tell me when it's live"}
          </button>
        </div>
      </section>

      <section className="px-4 pt-10 sm:px-8">
        <h2 className="display text-[30px]">How it would work</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-4">
          {PIPELINE.map((p, k) => {
            const lit = stage > k;
            return (
              <motion.div
                key={p.title}
                animate={{ y: lit ? -4 : 0, opacity: lit ? 1 : 0.55 }}
                transition={{ duration: 0.4, ease: easeOut }}
                className={cn("card relative p-5", lit && "ring-2 ring-accent")}
              >
                <span className={cn("flex h-11 w-11 items-center justify-center rounded-full transition-colors", lit ? "bg-accent text-white" : "bg-paper-2 text-muted")}>
                  {lit ? <Check className="h-5 w-5" /> : <p.icon className="h-5 w-5" />}
                </span>
                <div className="mt-4 font-display text-[18px] font-bold tracking-[-0.02em]">{p.title}</div>
                <p className="mt-1 text-[14px] text-ink-2">{p.body}</p>
                {k < PIPELINE.length - 1 && <ArrowRight className="absolute -right-3.5 top-1/2 hidden h-5 w-5 text-rule-2 md:block" />}
              </motion.div>
            );
          })}
        </div>
      </section>

      <section className="grid gap-4 px-4 pt-10 sm:px-8 md:grid-cols-3">
        {BENEFITS.map((b, k) => (
          <motion.div key={b.label} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: k * 0.08 }} className="card p-6">
            <div className="display text-[48px] text-accent">{b.stat}</div>
            <div className="mt-1 font-display text-[18px] font-bold tracking-[-0.02em]">{b.label}</div>
            <p className="mt-1 text-[14px] text-muted">{b.note}</p>
          </motion.div>
        ))}
      </section>

      <section className="grid gap-6 px-4 pt-10 sm:px-8 lg:grid-cols-2">
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-[20px] font-bold tracking-[-0.02em]">What it would pick up</h3>
            <span className="chip chip-peach">Example</span>
          </div>
          <div className="mt-4 space-y-2.5">
            <AnimatePresence>
              {EXAMPLE.map((e, k) => (
                <motion.div key={e.company} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + k * 0.15 }} className="flex items-center gap-3 rounded-[var(--r-md)] bg-paper px-4 py-3">
                  <Building2 className="h-5 w-5 text-muted" />
                  <div className="min-w-0 flex-1">
                    <div className={cn("text-[14.5px] font-semibold", e.kind !== "Startup" && "text-faint line-through")}>{e.company}</div>
                    <div className="text-[12.5px] text-muted">{e.role} · via {e.from}</div>
                  </div>
                  <span className={cn("chip", e.kind === "Startup" ? "chip-mint" : "")}>{e.kind}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
        <div className="card p-6">
          <h3 className="font-display text-[20px] font-bold tracking-[-0.02em]">What you'd be agreeing to</h3>
          <ul className="mt-4 space-y-3.5">
            {PROMISES.map((p) => (
              <li key={p.text} className="flex items-start gap-3 text-[14.5px] text-ink-2">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <p.icon className="h-4 w-4" />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
          <p className="mt-5 text-[13px] text-muted">
            Why it isn't live yet: Gmail read access needs Google's security review before it can be offered to everyone. Until then, nothing in
            this app touches your inbox.
          </p>
        </div>
      </section>
    </div>
  );
}
