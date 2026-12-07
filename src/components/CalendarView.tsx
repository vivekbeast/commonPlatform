"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { OutreachRecord, ScheduledEmail } from "@/types/outreach";
import { Avatar, cn } from "./ui";

interface CalendarViewProps {
  items: ScheduledEmail[];
  records: OutreachRecord[];
  testEmail: string;
  onReschedule: (id: string, sendAt: string) => Promise<void>;
  onCancel: (id: string) => Promise<void>;
  onOpenDraft: (founderId: string) => void;
  onGoMessages: () => void;
}

type CalEvent =
  | { kind: "send"; id: string; at: Date; item: ScheduledEmail }
  | { kind: "followup"; id: string; at: Date; record: OutreachRecord };

const STATUS: Record<string, { label: string; cls: string }> = {
  scheduled: { label: "Scheduled", cls: "bg-accent text-white" },
  sending: { label: "Sending", cls: "bg-accent text-white" },
  "sent-test": { label: "Test sent", cls: "bg-[var(--mint-soft)] text-[#0c7a4c]" },
  due: { label: "Due: send it", cls: "bg-[var(--peach-soft)] text-[#b9541b]" },
  failed: { label: "Failed", cls: "bg-[var(--rose-soft)] text-rose" },
};

const FOLLOW_UP_DAYS = 4;

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
function toLocalInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
const gmailUrl = (to: string, s: string, b: string) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(`[Test] ${s}`)}&body=${encodeURIComponent(b)}`;

export function CalendarView({ items, records, testEmail, onReschedule, onCancel, onOpenDraft, onGoMessages }: CalendarViewProps) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [openId, setOpenId] = useState<string | null>(null);
  const [when, setWhen] = useState("");

  const events = useMemo<CalEvent[]>(() => {
    const out: CalEvent[] = items.map((it) => ({ kind: "send", id: it.id, at: new Date(it.sendAt), item: it }));
    for (const r of records) {
      // Only real sends get a follow-up; a test copy to yourself isn't outreach yet.
      if (r.status !== "Sent") continue;
      const at = new Date(r.updatedAt);
      at.setDate(at.getDate() + FOLLOW_UP_DAYS);
      out.push({ kind: "followup", id: `f-${r.id}`, at, record: r });
    }
    return out.sort((a, b) => a.at.getTime() - b.at.getTime());
  }, [items, records]);

  const cells = useMemo(() => {
    const first = new Date(cursor);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    const weeks = Math.ceil((first.getDay() + new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()) / 7);
    return Array.from({ length: weeks * 7 }, (_, k) => {
      const d = new Date(start);
      d.setDate(start.getDate() + k);
      return d;
    });
  }, [cursor]);

  const open = events.find((e) => e.id === openId) ?? null;
  const today = new Date();
  const upcoming = items.filter((i) => i.status === "scheduled").length;
  const due = items.filter((i) => i.status === "due").length;

  return (
    <div className="flex h-full flex-col">
      <header className="sky-soft flex flex-wrap items-center justify-between gap-3 px-4 pb-4 pr-16 pt-6 sm:gap-4 sm:px-8 md:pr-8">
        <div>
          <h1 className="display text-[28px] sm:text-[34px]">Calendar</h1>
          <p className="mt-1 text-[15px] text-muted">
            <b className="text-accent">{upcoming}</b> scheduled
            {due > 0 && <> · <b className="text-peach">{due}</b> waiting on you</>} · follow-ups appear {FOLLOW_UP_DAYS} days after anything you mark as Sent
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}>
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="min-w-[150px] text-center font-display text-[20px] font-bold tracking-[-0.03em]">
            {cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          </span>
          <button type="button" className="icon-btn" aria-label="Next month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}>
            <ChevronRight className="h-5 w-5" />
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCursor(new Date(today.getFullYear(), today.getMonth(), 1))}>
            Today
          </button>
        </div>
      </header>

      {events.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <motion.span animate={{ rotate: [0, -6, 6, 0] }} transition={{ repeat: Infinity, duration: 4 }} className="flex h-20 w-20 items-center justify-center rounded-full bg-accent-soft text-accent">
            <CalendarDays className="h-9 w-9" />
          </motion.span>
          <h2 className="display text-[32px]">Nothing scheduled yet</h2>
          <p className="max-w-[40ch] text-[15.5px] text-muted">Open a draft and hit Schedule. Pick days and a time window, and we'll spread them out.</p>
          <button type="button" className="btn btn-primary btn-lg" onClick={onGoMessages}>Go to drafts</button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 gap-5 px-4 pb-24 sm:px-8 pt-2 md:pb-6">
          <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="grid grid-cols-7 border-b border-rule bg-[#f7faff] text-[12.5px] font-semibold text-muted">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="px-3 py-2.5">{d}</div>
              ))}
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-7" style={{ gridAutoRows: "minmax(0, 1fr)" }}>
              {cells.map((d, k) => {
                const inMonth = d.getMonth() === cursor.getMonth();
                const dayEvents = events.filter((e) => sameDay(e.at, d));
                return (
                  <div key={k} className={cn("min-h-[64px] overflow-hidden border-b border-r border-rule p-1 sm:min-h-[92px] sm:p-1.5", !inMonth && "bg-paper/60")}>
                    <div className={cn("mb-1 flex h-6 w-6 items-center justify-center rounded-full text-[12.5px] font-semibold tabular", sameDay(d, today) ? "bg-accent text-white" : inMonth ? "text-ink-2" : "text-faint")}>
                      {d.getDate()}
                    </div>
                    <div className="space-y-1">
                      {dayEvents.slice(0, 3).map((e, j) => (
                        <motion.button
                          key={e.id}
                          type="button"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: j * 0.04 }}
                          whileHover={{ scale: 1.03 }}
                          onClick={() => {
                            setOpenId(e.id);
                            setWhen(toLocalInput(e.at));
                          }}
                          className={cn(
                            "block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11.5px] font-semibold",
                            e.kind === "send" ? STATUS[e.item.status]?.cls : "border border-dashed border-rule-2 text-muted",
                            openId === e.id && "ring-2 ring-ink"
                          )}
                        >
                          {e.kind === "send"
                            ? `${e.at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} ${e.item.founderName.split(" ").slice(-1)[0]}`
                            : `↺ ${e.record.founderName.split(" ")[0]}`}
                        </motion.button>
                      ))}
                      {dayEvents.length > 3 && <div className="px-1.5 text-[11px] font-semibold text-muted">+{dayEvents.length - 3} more</div>}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-4 border-t border-rule px-4 py-2.5 text-[12px] font-semibold text-muted">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-accent" /> Scheduled</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--mint-soft)] ring-1 ring-mint" /> Test sent</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--peach-soft)] ring-1 ring-peach" /> Due</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-rule-2" /> Follow-up</span>
            </div>
          </div>

          <AnimatePresence>
            {open && (
              <motion.aside
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 24 }}
                className="card fixed inset-x-3 bottom-20 z-40 flex max-h-[70vh] flex-col overflow-hidden shadow-[var(--lift)] lg:static lg:w-[340px] lg:max-h-none lg:shrink-0 lg:shadow-none"
              >
                <div className="flex items-center justify-between px-5 pt-4">
                  <span className={cn("chip", open.kind === "send" ? STATUS[open.item.status]?.cls : "")}>
                    {open.kind === "send" ? STATUS[open.item.status]?.label : "Follow-up"}
                  </span>
                  <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpenId(null)}>
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {open.kind === "send" ? (
                  <div className="scroll-thin flex-1 overflow-y-auto px-5 pb-5 pt-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={open.item.founderName} size={44} />
                      <div>
                        <div className="font-display text-[18px] font-bold tracking-[-0.03em]">{open.item.founderName}</div>
                        <div className="text-[13px] text-muted">{open.item.startupName}</div>
                      </div>
                    </div>
                    <div className="mt-4 text-[15px] font-semibold">{open.item.subject}</div>
                    <p className="mt-2 line-clamp-6 whitespace-pre-line text-[13.5px] leading-relaxed text-ink-2">{open.item.body}</p>
                    {open.item.note && <p className="mt-3 text-[13px] text-muted">{open.item.note}</p>}

                    {(open.item.status === "scheduled" || open.item.status === "due" || open.item.status === "failed") && (
                      <div className="mt-5">
                        <label className="label" htmlFor="resched">Send at</label>
                        <input id="resched" type="datetime-local" className="field" value={when} onChange={(e) => setWhen(e.target.value)} />
                        <div className="mt-3 flex gap-2">
                          <button type="button" className="btn btn-primary btn-sm flex-1" onClick={() => void onReschedule(open.item.id, new Date(when).toISOString())}>
                            Move it
                          </button>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => { void onCancel(open.item.id); setOpenId(null); }}>
                            Cancel send
                          </button>
                        </div>
                      </div>
                    )}
                    {open.item.status === "due" && testEmail && (
                      <a className="btn btn-secondary btn-sm mt-3 w-full" href={gmailUrl(testEmail, open.item.subject, open.item.body)} target="_blank" rel="noreferrer">
                        Send the test from Gmail
                      </a>
                    )}
                    <button type="button" className="btn btn-ghost btn-sm mt-2 w-full" onClick={() => onOpenDraft(open.item.founderId)}>
                      Open the draft
                    </button>
                  </div>
                ) : (
                  <div className="px-5 pb-5 pt-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={open.record.founderName} size={44} />
                      <div>
                        <div className="font-display text-[18px] font-bold tracking-[-0.03em]">{open.record.founderName}</div>
                        <div className="text-[13px] text-muted">{open.record.startupName}</div>
                      </div>
                    </div>
                    <p className="mt-4 text-[14px] text-ink-2">
                      No reply yet? A short, friendly nudge {FOLLOW_UP_DAYS} days later is normal. Keep it to two lines and add one new thing you've built.
                    </p>
                    <button type="button" className="btn btn-primary btn-sm mt-4 w-full" onClick={() => onOpenDraft(open.record.founderId)}>
                      Open the conversation
                    </button>
                  </div>
                )}
              </motion.aside>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
