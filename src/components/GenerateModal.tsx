"use client";

import { motion } from "motion/react";
import { Avatar } from "./ui";

interface GenerateModalProps {
  total: number;
  done: number;
  currentName: string | null;
  onCancel: () => void;
}

/** Shown while drafts are written. Progress is real completed requests, not a timer. */
export function GenerateModal({ total, done, currentName, onCancel }: GenerateModalProps) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" role="dialog" aria-modal="true" aria-labelledby="gen-title">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 bg-[rgb(244_248_253/0.7)] backdrop-blur-md" />
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 26 }}
        className="card relative w-full max-w-[460px] overflow-hidden p-7 shadow-[var(--lift)]"
      >
        <h2 id="gen-title" className="display text-[30px]">
          Writing your emails
        </h2>
        <p className="mt-2 text-[14.5px] text-muted">Only facts from your resume and theirs. You review every one.</p>
        <div className="mt-7 flex items-center gap-3">
          {currentName && (
            <motion.span key={currentName} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
              <Avatar name={currentName} size={40} />
            </motion.span>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-semibold" aria-live="polite">
              {currentName ? `Writing to ${currentName}` : "Warming up"}
            </div>
            <div className="text-[13px] text-muted tabular">
              {done} of {total} done
            </div>
          </div>
          <span className="display text-[34px] text-accent tabular">{pct}%</span>
        </div>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-paper-2">
          <motion.div
            className="h-full rounded-full"
            style={{ background: "linear-gradient(90deg, var(--sky-2), var(--accent))" }}
            animate={{ width: `${Math.max(6, pct)}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 20 }}
          />
        </div>
        <div className="mt-7 flex justify-end">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Stop here
          </button>
        </div>
      </motion.div>
    </div>
  );
}
