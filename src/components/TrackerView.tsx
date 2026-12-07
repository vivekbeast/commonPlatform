"use client";

import { useMemo } from "react";
import { LayoutGroup, motion } from "motion/react";
import { Download, KanbanSquare, Trash2 } from "lucide-react";
import { OutreachRecord, OutreachStatus } from "@/types/outreach";
import { Avatar, CountUp, cn } from "./ui";

interface TrackerViewProps {
  records: OutreachRecord[];
  onUpdate: (id: string, patch: Partial<OutreachRecord>) => void;
  onDelete: (id: string) => void;
  onOpenDraft: (founderId: string) => void;
  onGoPeople: () => void;
}

const COLUMNS: { status: OutreachStatus; label: string; emoji: string; tint: string }[] = [
  { status: "Test Sent", label: "Tested", emoji: "🧪", tint: "var(--paper-2)" },
  { status: "Sent", label: "Sent", emoji: "📨", tint: "var(--accent-soft)" },
  { status: "Replied", label: "Replied", emoji: "💬", tint: "var(--mint-soft)" },
  { status: "Meeting", label: "Meeting", emoji: "🤝", tint: "#efeaff" },
  { status: "No reply", label: "No reply", emoji: "🌙", tint: "var(--peach-soft)" },
];

function normalize(s: OutreachStatus): OutreachStatus {
  if (s === "Awaiting Reply" || s === "Follow-up Due") return "Sent";
  if (s === "Drafted") return "Test Sent";
  return s;
}

function ago(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d}d ago`;
}

function toCsv(records: OutreachRecord[]) {
  const head = ["Name", "Role", "Startup", "Subject", "Status", "Updated", "Notes"];
  const esc = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [head.join(","), ...records.map((r) => [r.founderName, r.founderRole, r.startupName, r.subject, r.status, r.updatedAt, r.notes].map(esc).join(","))].join("\n");
}

export function TrackerView({ records, onUpdate, onDelete, onOpenDraft, onGoPeople }: TrackerViewProps) {
  const byStatus = useMemo(() => {
    const m = new Map<OutreachStatus, OutreachRecord[]>();
    for (const c of COLUMNS) m.set(c.status, []);
    for (const r of records) m.get(normalize(r.status))?.push(r);
    return m;
  }, [records]);
  const contacted = records.filter((r) => normalize(r.status) !== "Test Sent").length;
  const replied = (byStatus.get("Replied")?.length ?? 0) + (byStatus.get("Meeting")?.length ?? 0);

  function exportCsv() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([toCsv(records)], { type: "text/csv" }));
    a.download = "commonground-outreach.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="flex h-full flex-col">
      <header className="sky-soft flex flex-wrap items-center justify-between gap-3 px-4 pb-4 pr-16 pt-6 sm:gap-4 sm:px-8 md:pr-8">
        <div>
          <h1 className="display text-[28px] sm:text-[34px]">Tracker</h1>
          <p className="mt-1 text-[15px] text-muted">Move people along as things happen.</p>
        </div>
        <div className="flex items-center gap-6">
          {[
            ["Contacted", contacted],
            ["Replies", replied],
          ].map(([l, v]) => (
            <div key={l as string} className="text-right">
              <div className="display text-[30px] tabular"><CountUp value={v as number} /></div>
              <div className="text-[12px] font-semibold text-muted">{l}</div>
            </div>
          ))}
          <div className="text-right">
            <div className="display text-[30px] text-accent tabular">{contacted ? `${Math.round((replied / contacted) * 100)}%` : "—"}</div>
            <div className="text-[12px] font-semibold text-muted">Reply rate</div>
          </div>
          <button type="button" className="btn btn-secondary" disabled={!records.length} onClick={exportCsv}>
            <Download className="h-4 w-4" /> CSV
          </button>
        </div>
      </header>

      {records.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-accent-soft text-accent">
            <KanbanSquare className="h-9 w-9" />
          </span>
          <h2 className="display text-[32px]">Your board is empty</h2>
          <p className="max-w-[40ch] text-[15.5px] text-muted">Send yourself a test of any draft and it lands here, ready to track.</p>
          <button type="button" className="btn btn-primary btn-lg" onClick={onGoPeople}>Find people</button>
        </div>
      ) : (
        <LayoutGroup>
          <div className="scroll-thin flex min-h-0 flex-1 gap-4 overflow-x-auto px-4 pb-24 sm:px-8 pt-2 md:pb-6">
            {COLUMNS.map((col) => {
              const list = byStatus.get(col.status) ?? [];
              return (
                <div key={col.status} className="flex min-w-[220px] flex-1 flex-col rounded-[var(--r-lg)] p-2.5" style={{ background: col.tint }}>
                  <div className="flex items-center justify-between px-2 pb-2.5 pt-1">
                    <span className="font-display text-[17px] font-bold tracking-[-0.02em]">{col.emoji} {col.label}</span>
                    <span className="chip bg-white tabular">{list.length}</span>
                  </div>
                  <div className="scroll-thin min-h-0 flex-1 space-y-2.5 overflow-y-auto">
                    {list.map((r) => (
                      <motion.div
                        key={r.id}
                        layoutId={r.id}
                        layout
                        transition={{ type: "spring", stiffness: 400, damping: 34 }}
                        className="card p-3.5"
                      >
                        <button type="button" className="flex w-full items-center gap-2.5 text-left" onClick={() => onOpenDraft(r.founderId)}>
                          <Avatar name={r.founderName} size={34} />
                          <span className="min-w-0">
                            <span className="block truncate text-[14.5px] font-semibold">{r.founderName}</span>
                            <span className="block truncate text-[12.5px] text-muted">{r.startupName} · {ago(r.updatedAt)}</span>
                          </span>
                        </button>
                        <p className="mt-2 line-clamp-2 text-[13px] text-ink-2">{r.subject}</p>
                        <input
                          className="mt-2 h-8 w-full rounded-lg bg-paper px-2.5 text-[13px] outline-none placeholder:text-faint focus:bg-white focus:shadow-[inset_0_0_0_1.5px_var(--accent)]"
                          defaultValue={r.notes}
                          placeholder="Add a note"
                          aria-label={`Note for ${r.founderName}`}
                          onBlur={(e) => e.target.value !== r.notes && onUpdate(r.id, { notes: e.target.value })}
                        />
                        <div className="mt-2.5 flex flex-wrap items-center gap-1">
                          {COLUMNS.filter((c) => c.status !== col.status).map((c) => (
                            <button
                              key={c.status}
                              type="button"
                              title={`Move to ${c.label}`}
                              aria-label={`Move ${r.founderName} to ${c.label}`}
                              className="rounded-full px-1.5 py-0.5 text-[14px] transition-transform hover:scale-125"
                              onClick={() => onUpdate(r.id, { status: c.status, updatedAt: new Date().toISOString() })}
                            >
                              {c.emoji}
                            </button>
                          ))}
                          <button type="button" className={cn("icon-btn ml-auto h-7 w-7")} aria-label={`Remove ${r.founderName}`} onClick={() => onDelete(r.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    ))}
                    {list.length === 0 && <div className="rounded-[var(--r-md)] border-2 border-dashed border-white/80 px-3 py-6 text-center text-[12.5px] font-semibold text-muted">Nobody here yet</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </LayoutGroup>
      )}
    </div>
  );
}
