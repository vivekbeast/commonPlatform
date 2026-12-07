"use client";

import { motion } from "motion/react";
import { Check, FileUp, RefreshCw, UserRound } from "lucide-react";
import { UserBackground } from "@/types/outreach";
import { WorkingDots, cn } from "./ui";

export interface ProfileGap {
  key: string;
  label: string;
  done: boolean;
}

/** What People needs before a ranking means anything. */
export function profileGaps(p: UserBackground): ProfileGap[] {
  return [
    { key: "education", label: "Your college", done: p.education.length > 0 },
    { key: "skills", label: "At least 3 skills", done: p.skills.length >= 3 },
    { key: "role", label: "The role you want", done: Boolean(p.targetRole.trim()) },
    { key: "work", label: "A project or a past company", done: p.projects.length + p.pastCompanies.length > 0 },
  ];
}

export function profileReady(p: UserBackground) {
  return profileGaps(p).every((g) => g.done);
}

interface Props {
  profile: UserBackground;
  rereading: boolean;
  onFillProfile: () => void;
  onUploadAgain: () => void;
  onReread: (() => void) | null;
}

/** Shown instead of the People list until the profile has what the ranking needs. */
export function ProfileChecklist({ profile, rereading, onFillProfile, onUploadAgain, onReread }: Props) {
  const gaps = profileGaps(profile);
  const doneCount = gaps.filter((g) => g.done).length;
  return (
    <div className="flex h-full items-center justify-center px-4 py-10">
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="card w-full max-w-[520px] p-6 sm:p-8">
        <div className="flex items-center justify-between">
          <h1 className="display text-[30px] sm:text-[36px]">Almost there</h1>
          <span className="chip chip-accent tabular">
            {doneCount}/{gaps.length}
          </span>
        </div>
        <p className="mt-2 text-[15px] text-muted">
          We'll rank founders once we know these. Without them, every match would be a guess.
        </p>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-paper-2">
          <motion.div className="h-full rounded-full bg-accent" initial={{ width: 0 }} animate={{ width: `${(doneCount / gaps.length) * 100}%` }} />
        </div>
        <ul className="mt-6 space-y-2.5">
          {gaps.map((g, k) => (
            <motion.li
              key={g.key}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: k * 0.06 }}
              className={cn("flex items-center gap-3 rounded-[var(--r-md)] px-4 py-3", g.done ? "bg-[var(--mint-soft)]" : "bg-paper")}
            >
              <span className={cn("flex h-7 w-7 items-center justify-center rounded-full", g.done ? "bg-mint text-white" : "bg-surface text-faint ring-1 ring-rule-2")}>
                {g.done ? <Check className="h-4 w-4" /> : <span className="text-[12px] font-bold">{k + 1}</span>}
              </span>
              <span className={cn("text-[15px] font-semibold", g.done ? "text-[#0c7a4c]" : "text-ink")}>{g.label}</span>
            </motion.li>
          ))}
        </ul>
        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
          <button type="button" className="btn btn-primary flex-1" onClick={onFillProfile}>
            <UserRound className="h-4 w-4" /> Fill in my profile
          </button>
          {onReread ? (
            <button type="button" className="btn btn-secondary flex-1" onClick={onReread} disabled={rereading}>
              {rereading ? <WorkingDots className="text-accent" /> : <RefreshCw className="h-4 w-4" />} Re-read my resume
            </button>
          ) : (
            <button type="button" className="btn btn-secondary flex-1" onClick={onUploadAgain}>
              <FileUp className="h-4 w-4" /> Upload resume
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
