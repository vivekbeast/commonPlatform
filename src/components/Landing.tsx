"use client";

import { motion } from "motion/react";
import { ArrowRight, CalendarClock, FileUp, Inbox, MailCheck, Users } from "lucide-react";
import { ColdEmailStory } from "./ColdEmailStory";
import { CountUp, Logo, easeOut } from "./ui";

export interface PreviewData {
  founderCount: number;
  startupCount: number;
  startups: string[];
}

interface LandingProps {
  preview: PreviewData | null;
  signedIn: boolean;
  onGetStarted: () => void;
  onLogIn: () => void;
}

const STEPS = [
  { icon: FileUp, title: "Drop your resume", body: "We pull out your college, companies, skills and projects in seconds. You fix anything we got wrong." },
  { icon: Users, title: "Meet your people", body: "Founders ranked by what you really share: same college, same old team, same stack." },
  { icon: MailCheck, title: "Send the right note", body: "Short drafts built only from true facts. Edit, send yourself a test, then schedule." },
];

export function Landing({ preview, signedIn, onGetStarted, onLogIn }: LandingProps) {
  const startups = preview?.startups ?? [];
  return (
    <div className="min-h-screen bg-paper">
      <section className="sky overflow-hidden pb-10">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6 sm:py-6">
          <Logo onSky />
          <div className="flex items-center gap-2">
            {!signedIn && (
              <button type="button" className="btn btn-glass" onClick={onLogIn}>
                Log in
              </button>
            )}
            <button type="button" className="btn btn-white" onClick={onGetStarted}>
              {signedIn ? "Open app" : "Get started"}
            </button>
          </div>
        </header>

        <div className="mx-auto max-w-5xl px-5 pt-10 text-center sm:px-6 sm:pt-20">
          <motion.span
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: easeOut }}
            className="chip chip-glass"
          >
            For people who want to work at Indian startups
          </motion.span>
          <motion.h1
            initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.8, ease: easeOut, delay: 0.05 }}
            className="display mx-auto mt-6 max-w-[15ch] text-[46px] text-white sm:text-[92px]"
            style={{ textShadow: "0 2px 30px rgb(31 102 214 / 0.25)" }}
          >
            Cold emails that start on common ground.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: easeOut, delay: 0.2 }}
            className="mx-auto mt-7 max-w-[52ch] text-[18px] leading-relaxed text-[#2c4a78]"
          >
            Upload your resume. We find the founders at{" "}
            <b>{preview ? <CountUp value={preview.startupCount} /> : "46"} Indian startups</b> you actually share
            something with, and write each one a short note.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: easeOut, delay: 0.3 }}
            className="mt-9 flex flex-wrap items-center justify-center gap-3"
          >
            <button type="button" className="btn btn-white btn-lg" onClick={onGetStarted}>
              {signedIn ? "Open app" : "Find my founders"} <ArrowRight className="h-5 w-5" />
            </button>
            <span className="text-[14px] font-medium text-[#2c4a78]">Free · about 2 minutes</span>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease: easeOut, delay: 0.45 }}
          className="mt-8 px-4 pb-14 sm:mt-10 sm:px-6"
        >
          <ColdEmailStory />
        </motion.div>
      </section>

      {startups.length > 0 && (
        <div className="marquee border-y border-rule bg-surface py-5">
          <div className="marquee-track">
            {[...startups, ...startups].map((s, k) => (
              <span key={k} className="mx-7 inline-flex items-center gap-7 font-display text-[22px] font-bold tracking-[-0.03em] text-ink-2">
                {s} <span className="text-[14px] text-accent">●</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <section className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="display text-center text-[40px] sm:text-[52px]">Three steps. No spray and pray.</h2>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {STEPS.map((s, k) => (
            <motion.div
              key={s.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.55, ease: easeOut, delay: k * 0.08 }}
              whileHover={{ y: -6 }}
              className="card p-7"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <s.icon className="h-5 w-5" />
                </span>
                <span className="font-display text-[48px] font-bold tracking-[-0.05em] text-rule-2">0{k + 1}</span>
              </div>
              <h3 className="mt-6 text-[24px]">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{s.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="sky flex flex-col items-start gap-6 overflow-hidden rounded-[var(--r-xl)] p-9 sm:flex-row sm:items-center">
          <span className="float flex h-16 w-16 shrink-0 items-center justify-center rounded-[var(--r-md)] bg-white text-accent shadow-lg">
            <Inbox className="h-7 w-7" />
          </span>
          <div className="flex-1 text-gray-900">
            <span className="chip chip-glass">Coming soon</span>
            <h2 className="mt-3 text-[30px] tracking-[-0.04em]">Turn job-alert spam into a hit list.</h2>
            <p className="mt-2 max-w-[60ch] text-[15px] text-gray-600">
              Connect Gmail (read-only, job-board senders only) and every Glassdoor, Wellfound and LinkedIn alert becomes
              startups to reach, with founders found for you.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-[14px] font-semibold text-white">
            <CalendarClock className="h-4 w-4" /> Scheduling is live
          </span>
        </div>
      </section>

      <footer className="mx-auto max-w-6xl border-t border-rule px-6 py-7 text-[13px] text-muted">
        Built and Developed by <span className="font-semibold text-black">Vivek Tarnallya</span> <b className="text-ink-2">💙</b> ·{" "}
      </footer>
    </div>
  );
}
