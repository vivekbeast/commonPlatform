"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, X } from "lucide-react";
import { Avatar, WorkingDots, cn } from "./ui";

interface Target {
  founderId: string;
  name: string;
}

interface ScheduleSheetProps {
  targets: Target[];
  onClose: () => void;
  onConfirm: (items: { founderId: string; sendAt: string }[]) => Promise<void>;
}

const START_HOUR = 6;
const END_HOUR = 22;
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, k) => START_HOUR + k);

function dayKey(d: Date) {
  return d.toDateString();
}
function fmtHour(h: number) {
  const ampm = h >= 12 ? "PM" : "AM";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh} ${ampm}`;
}

/**
 * Spread emails over the chosen days and time window: evenly per day, evenly spaced inside
 * the window, nudged by a few minutes so they don't all land on the same tick.
 */
export function planSchedule(targets: Target[], days: Date[], startH: number, endH: number) {
  const now = Date.now() + 2 * 60_000;
  const usable = days.filter((d) => {
    const end = new Date(d);
    end.setHours(endH, 0, 0, 0);
    return end.getTime() > now;
  });
  if (!usable.length) return [];
  const perDay = Math.ceil(targets.length / usable.length);
  const plan: { founderId: string; sendAt: string; day: string }[] = [];
  targets.forEach((t, k) => {
    const day = usable[Math.floor(k / perDay)];
    const slot = k % perDay;
    const start = new Date(day);
    start.setHours(startH, 0, 0, 0);
    const windowStart = Math.max(start.getTime(), now);
    const end = new Date(day);
    end.setHours(endH, 0, 0, 0);
    const span = end.getTime() - windowStart;
    const step = span / perDay;
    const jitter = ((k * 7919) % 9) * 60_000; // deterministic 0–8 min
    let at = windowStart + step * slot + Math.min(jitter, step / 2);
    at = Math.round(at / 300_000) * 300_000; // round to 5 minutes
    plan.push({ founderId: t.founderId, sendAt: new Date(Math.max(at, now)).toISOString(), day: dayKey(day) });
  });
  return plan;
}

export function ScheduleSheet({ targets, onClose, onConfirm }: ScheduleSheetProps) {
  const days = useMemo(() => {
    const out: Date[] = [];
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    for (let k = 0; k < 7; k++) {
      out.push(new Date(d));
      d.setDate(d.getDate() + 1);
    }
    return out;
  }, []);
  const [startH, setStartH] = useState(10);
  const [endH, setEndH] = useState(13);
  const [on, setOn] = useState<Set<string>>(() => {
    // Default: the next three weekdays, Tue–Thu style, skipping today.
    const picks = days.slice(1).filter((d) => d.getDay() >= 1 && d.getDay() <= 5).slice(0, 3);
    return new Set(picks.map(dayKey));
  });
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosen = days.filter((d) => on.has(dayKey(d)));
  const plan = planSchedule(targets, chosen, startH, endH);
  const perDay = new Map<string, number>();
  for (const p of plan) perDay.set(p.day, (perDay.get(p.day) ?? 0) + 1);
  const now = Date.now();

  function toggleDay(d: Date) {
    const k = dayKey(d);
    setOn((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(plan.map(({ founderId, sendAt }) => ({ founderId, sendAt })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't schedule. Try again?");
      setBusy(false);
    }
  }

  const barLeft = ((startH - START_HOUR) / (END_HOUR - START_HOUR)) * 100;
  const barWidth = ((endH - startH) / (END_HOUR - START_HOUR)) * 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="sched-title">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 bg-[rgb(15_26_46/0.3)] backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 28 }}
        className="card relative flex max-h-[92vh] w-full max-w-[760px] flex-col overflow-hidden shadow-[var(--lift)]"
      >
        <div className="flex items-start justify-between gap-4 px-7 pt-6">
          <div className="min-w-0">
            <h2 id="sched-title" className="display text-[30px]">
              When should {targets.length === 1 ? "it" : `these ${targets.length}`} go out?
            </h2>
            <div className="mt-2 flex items-center gap-2">
              <div className="flex -space-x-2">
                {targets.slice(0, 5).map((t) => (
                  <span key={t.founderId} className="rounded-full ring-2 ring-white">
                    <Avatar name={t.name} size={28} />
                  </span>
                ))}
              </div>
              <span className="truncate text-[14px] text-muted">{targets.map((t) => t.name).join(", ")}</span>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-7 py-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[14px] font-semibold">Between</span>
            <select className="field w-auto rounded-full font-semibold" value={startH} onChange={(e) => setStartH(Math.min(Number(e.target.value), endH - 1))} aria-label="From">
              {HOURS.slice(0, -1).map((h) => (
                <option key={h} value={h}>{fmtHour(h)}</option>
              ))}
            </select>
            <span className="text-[14px] font-semibold">and</span>
            <select className="field w-auto rounded-full font-semibold" value={endH} onChange={(e) => setEndH(Math.max(Number(e.target.value), startH + 1))} aria-label="To">
              {HOURS.slice(1).map((h) => (
                <option key={h} value={h}>{fmtHour(h)}</option>
              ))}
            </select>
            <span className="text-[13px] text-muted">your local time</span>
            <button type="button" className="chip chip-accent ml-auto" onClick={() => { setStartH(10); setEndH(12); }}>
              ✨ Founder-friendly: 10–12
            </button>
          </div>

          <div className="mt-5 grid grid-cols-[150px_1fr_110px] items-center gap-y-2 text-[14px]">
            <span />
            <div className="flex justify-between px-1 text-[11.5px] font-semibold text-faint">
              {[6, 9, 12, 15, 18, 21].map((h) => (
                <span key={h}>{fmtHour(h)}</span>
              ))}
            </div>
            <span />
            {days.map((d) => {
              const k = dayKey(d);
              const end = new Date(d);
              end.setHours(endH, 0, 0, 0);
              const passed = end.getTime() < now;
              const active = on.has(k) && !passed;
              const isToday = dayKey(new Date()) === k;
              return (
                <div key={k} className="contents">
                  <label className={cn("flex cursor-pointer items-center gap-3 font-semibold", passed && "opacity-40")}>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={active}
                      disabled={passed}
                      onClick={() => toggleDay(d)}
                      className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", active ? "bg-accent" : "bg-rule-2")}
                    >
                      <motion.span layout className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow" style={{ left: active ? 22 : 2 }} />
                    </button>
                    <span>
                      {d.toLocaleDateString(undefined, { weekday: "short" })} <span className="text-muted">{isToday ? "Today" : d.getDate()}</span>
                    </span>
                  </label>
                  <div className="relative h-7 rounded-full bg-paper-2" style={passed ? { backgroundImage: "repeating-linear-gradient(45deg, transparent 0 6px, rgb(15 26 46 / 0.05) 6px 12px)" } : undefined}>
                    <AnimatePresence>
                      {active && (
                        <motion.span
                          initial={{ opacity: 0, scaleX: 0.4 }}
                          animate={{ opacity: 1, scaleX: 1 }}
                          exit={{ opacity: 0, scaleX: 0.4 }}
                          className="absolute top-1 h-5 rounded-full"
                          style={{ left: `${barLeft}%`, width: `${barWidth}%`, background: "linear-gradient(90deg, var(--sky-2), var(--accent))", transformOrigin: "left" }}
                        />
                      )}
                    </AnimatePresence>
                  </div>
                  <span className="text-right text-[13px] font-semibold text-muted tabular">
                    {passed ? "Passed" : active ? `${perDay.get(k) ?? 0} email${(perDay.get(k) ?? 0) === 1 ? "" : "s"}` : "Off"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="border-t border-rule bg-[#f7faff] px-7 py-4">
          <AnimatePresence mode="wait">
            {!confirming ? (
              <motion.div key="a" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[14px] text-ink-2">
                  {plan.length
                    ? <>{plan.length} email{plan.length === 1 ? "" : "s"} across <b>{chosen.filter((d) => perDay.has(dayKey(d))).map((d) => d.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })).join(", ")}</b></>
                    : "Pick at least one day that hasn't passed."}
                </span>
                <button type="button" className="btn btn-primary" disabled={!plan.length} onClick={() => setConfirming(true)}>
                  <CalendarClock className="h-4 w-4" /> Schedule {plan.length}
                </button>
              </motion.div>
            ) : (
              <motion.div key="b" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <p className="text-[14px] text-ink-2">
                  Safe mode: at each time, a <b>test copy</b> goes to <b>your</b> inbox, not the founder. You can move or cancel any of them from the Calendar.
                </p>
                {error && <p className="mt-2 text-[13.5px] font-medium text-rose">{error}</p>}
                <div className="mt-3 flex justify-end gap-2">
                  <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>
                    Change days
                  </button>
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void confirm()}>
                    {busy && <WorkingDots />} Yes, schedule
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
