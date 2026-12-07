"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, Mail, RefreshCw, Search, Sparkles, X } from "lucide-react";
import { api } from "@/lib/client-api";
import { PeoplePage, RankedFounder } from "@/types/outreach";
import { PersonPanel } from "./PersonPanel";
import { SECTORS, SECTOR_EMOJI } from "./ProfileEditor";
import { Avatar, CountUp, MatchRing, WorkingDots, cn, easeOut } from "./ui";

const PAGE_SIZE = 20;

interface PeopleViewProps {
  firstName: string;
  targetRole: string;
  /** Bumped after the profile is saved, so the ranking is fetched again. */
  refreshKey: number;
  selectedIds: string[];
  draftCount: number;
  onSelectedChange: (ids: string[]) => void;
  onGenerate: (ids: string[]) => void;
  onOpenDrafts: () => void;
  /** Every founder this view loads is handed up, so drafts and the schedule can use it without refetching. */
  onLoaded?: (items: RankedFounder[]) => void;
  onVerified?: (founderId: string, v: NonNullable<RankedFounder["verification"]>) => void;
}

const BACKGROUND_WHY = /alum|alumni|^Ex-/;

/** The founder's top reasons; personal hooks (same college/company) highlighted. */
function WhyChips({ why }: { why: string[] }) {
  if (!why.length) return <span className="text-faint">—</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {why.map((w) => (
        <span key={w} className={cn("chip", BACKGROUND_WHY.test(w) ? "chip-accent" : "")}>
          {w}
        </span>
      ))}
    </span>
  );
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        className={cn("field cursor-pointer appearance-none rounded-full pr-9 font-semibold", value !== "All" && "text-accent")}
        style={{ height: 42, width: "auto", fontSize: 14 }}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="All">{label}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[10px] text-muted">▼</span>
    </label>
  );
}

/** Page numbers with gaps: 1 … 4 5 [6] 7 8 … 20 */
function pageList(current: number, count: number): (number | "gap")[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const out: (number | "gap")[] = [1];
  const from = Math.max(2, current - 1);
  const to = Math.min(count - 1, current + 1);
  if (from > 2) out.push("gap");
  for (let i = from; i <= to; i++) out.push(i);
  if (to < count - 1) out.push("gap");
  out.push(count);
  return out;
}

function Pager({ page, pageCount, total, pageSize, onPage }: { page: number; pageCount: number; total: number; pageSize: number; onPage: (p: number) => void }) {
  if (total === 0) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <nav className="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label="Pages">
      <span className="text-[13.5px] text-muted tabular">
        Showing <b className="text-ink">{first}–{last}</b> of {total}
      </span>
      {pageCount > 1 && (
        <div className="flex items-center gap-1">
          <button type="button" className="icon-btn" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <ChevronLeft className="h-5 w-5" />
          </button>
          {pageList(page, pageCount).map((p, i) =>
            p === "gap" ? (
              <span key={`g${i}`} className="px-1 text-faint">…</span>
            ) : (
              <button
                key={p}
                type="button"
                aria-current={p === page ? "page" : undefined}
                className={cn(
                  "h-9 min-w-9 rounded-full px-2.5 text-[14px] font-semibold tabular transition-colors",
                  p === page ? "bg-ink text-white" : "text-ink-2 hover:bg-accent-soft"
                )}
                onClick={() => onPage(p)}
              >
                {p}
              </button>
            )
          )}
          <button type="button" className="icon-btn" aria-label="Next page" disabled={page >= pageCount} onClick={() => onPage(page + 1)}>
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </nav>
  );
}

export function PeopleView({
  firstName,
  targetRole,
  refreshKey,
  selectedIds,
  draftCount,
  onSelectedChange,
  onGenerate,
  onOpenDrafts,
  onLoaded,
  onVerified,
}: PeopleViewProps) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [sector, setSector] = useState("All");
  const [city, setCity] = useState("All");
  const [stage, setStage] = useState("All");
  const [bestOnly, setBestOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PeoplePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  // When the popup browses past the end of a page, open the first/last person of the next/previous one.
  const pendingOpen = useRef<"first" | "last" | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;

  // Wait for typing to pause before asking the server.
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const filterKey = JSON.stringify([debounced, sector, city, stage, bestOnly, refreshKey]);
  const lastFilterKey = useRef(filterKey);

  useEffect(() => {
    // Any filter change starts again from page 1 (without first fetching the old page number).
    if (filterKey !== lastFilterKey.current) {
      lastFilterKey.current = filterKey;
      if (page !== 1) {
        pendingOpen.current = null;
        setPage(1);
        return;
      }
    }
    const ctrl = new AbortController();
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (debounced) params.set("q", debounced);
    if (sector !== "All") params.set("sector", sector);
    if (city !== "All") params.set("city", city);
    if (stage !== "All") params.set("stage", stage);
    if (bestOnly) params.set("best", "1");
    setLoading(true);
    setError(null);
    api(`/api/people?${params}`, { signal: ctrl.signal })
      .then(async (res) => {
        if (res.status === 429) throw new Error("Slow down a little. Try again in a minute.");
        if (res.status === 409) throw new Error("Saving your profile… try again in a second.");
        if (!res.ok) throw new Error("Couldn't load founders.");
        const body = (await res.json()) as PeoplePage;
        setData(body);
        onLoadedRef.current?.(body.items);
        if (pendingOpen.current && body.items.length) {
          setOpenId(pendingOpen.current === "first" ? body.items[0].id : body.items[body.items.length - 1].id);
        } else {
          scroller.current?.scrollTo({ top: 0 });
        }
        pendingOpen.current = null;
      })
      .catch((e: unknown) => {
        if ((e as Error).name === "AbortError") return;
        setError((e as Error).message || "Couldn't load founders.");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [page, filterKey, retry]); // eslint-disable-line react-hooks/exhaustive-deps -- filterKey covers the filters

  const items = data?.items ?? [];
  const summary = data?.summary;
  const pageCount = data?.pageCount ?? 1;
  const selected = new Set(selectedIds);
  const allShownSelected = items.length > 0 && items.every((f) => selected.has(f.id));
  const open = items.find((f) => f.id === openId) ?? null;

  const openIdx = open ? items.findIndex((f) => f.id === open.id) : -1;
  const canPrev = openIdx > 0 || (openIdx === 0 && page > 1);
  const canNext = openIdx >= 0 && (openIdx < items.length - 1 || page < pageCount);

  const closeModal = () => {
    pendingOpen.current = null;
    setOpenId(null);
  };

  const goPrev = useCallback(() => {
    if (openIdx > 0) setOpenId(items[openIdx - 1].id);
    else if (page > 1) {
      pendingOpen.current = "last";
      setPage(page - 1);
    }
  }, [openIdx, items, page]);
  const goNext = useCallback(() => {
    if (openIdx >= 0 && openIdx < items.length - 1) setOpenId(items[openIdx + 1].id);
    else if (page < pageCount) {
      pendingOpen.current = "first";
      setPage(page + 1);
    }
  }, [openIdx, items, page, pageCount]);

  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
      else if (e.key === "ArrowLeft" && canPrev) goPrev();
      else if (e.key === "ArrowRight" && canNext) goNext();
    };
    window.addEventListener("keydown", onKey);
    // Keep the page behind from scrolling while the popup is open.
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [openId, canPrev, canNext, goPrev, goNext]); // eslint-disable-line react-hooks/exhaustive-deps -- closeModal only touches a ref + setter

  const toggle = (id: string) => onSelectedChange(selected.has(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  const toggleAll = () => {
    if (allShownSelected) {
      const shown = new Set(items.map((f) => f.id));
      onSelectedChange(selectedIds.filter((id) => !shown.has(id)));
    } else onSelectedChange([...new Set([...selectedIds, ...items.map((f) => f.id)])]);
  };
  const filtersActive = sector !== "All" || city !== "All" || stage !== "All" || bestOnly || query;
  const firstLoad = loading && !data;

  return (
    <div className="flex h-full flex-col">
      <header className="sky-soft flex flex-wrap items-end justify-between gap-3 px-4 pb-4 pt-6 pr-16 sm:px-8 sm:pb-5 sm:pt-7 md:pr-8">
        <div>
          <motion.h1 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="display text-[32px] sm:text-[40px]">
            Hey {firstName || "there"} 👋
          </motion.h1>
          <p className="mt-2 max-w-[80ch] text-[15px] text-ink-2 sm:text-[16px]">
            {summary ? (
              <>
                {summary.ranked} founders ranked for you{targetRole ? ` as a ${targetRole.toLowerCase()}` : ""}:{" "}
                <b className="text-accent"><CountUp value={summary.role} /></b> hire for your role ·{" "}
                <b className="text-accent"><CountUp value={summary.stack} /></b> use your stack
                {summary.shared > 0 && (
                  <>
                    {" "}· <b className="text-accent"><CountUp value={summary.shared} /></b> share your background
                  </>
                )}
              </>
            ) : (
              "Ranking founders for you…"
            )}
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onOpenDrafts} disabled={draftCount === 0}>
          <Mail className="h-4 w-4" /> Drafts{draftCount ? ` · ${draftCount}` : ""}
        </button>
      </header>

      <div className="flex flex-col gap-2.5 px-4 pb-4 sm:px-8 lg:flex-row lg:items-center">
        <label className="relative w-full lg:max-w-[360px]">
          <span className="sr-only">Search</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input
            className="field rounded-full pl-11"
            style={{ height: 42 }}
            placeholder="Search name, startup, college…"
            maxLength={80}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="scroll-thin -mx-4 flex items-center gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-0 lg:flex-1">
          <FilterSelect label="Sector" value={sector} options={SECTORS} onChange={setSector} />
          <FilterSelect label="City" value={city} options={data?.facets.cities ?? []} onChange={setCity} />
          <FilterSelect label="Stage" value={stage} options={data?.facets.stages ?? []} onChange={setStage} />
          <button type="button" className="toggle" style={{ height: 42 }} aria-pressed={bestOnly} onClick={() => setBestOnly((v) => !v)}>
            <Sparkles className="h-4 w-4" /> Best fits only
          </button>
          {filtersActive && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setQuery("");
                setSector("All");
                setCity("All");
                setStage("All");
                setBestOnly(false);
              }}
            >
              Reset
            </button>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-2 text-[13px] font-medium text-muted tabular">
            {loading && data && <WorkingDots className="text-accent" />}
            {data ? `${data.total} of ${data.summary.ranked}` : ""}
          </span>
        </div>
      </div>

      <div ref={scroller} className="scroll-thin min-h-0 flex-1 overflow-auto px-4 pb-36 sm:px-8">
        {error ? (
          <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
            <p className="text-[15px] text-ink-2">{error}</p>
            <button type="button" className="btn btn-secondary" onClick={() => setRetry((n) => n + 1)}>
              <RefreshCw className="h-4 w-4" /> Try again
            </button>
          </div>
        ) : firstLoad ? (
          <div className="card space-y-3 p-4" aria-busy="true" aria-label="Loading founders">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="flex animate-pulse items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-rule" />
                <div className="h-4 flex-1 rounded-full bg-rule" />
                <div className="hidden h-4 w-1/4 rounded-full bg-rule sm:block" />
              </div>
            ))}
          </div>
        ) : (
          <div className={cn("transition-opacity", loading && "opacity-60")}>
            {/* Phones: a card per founder instead of a wide table */}
            <ul className="space-y-2.5 md:hidden">
              {items.map((f) => {
                const isSel = selected.has(f.id);
                return (
                  <li key={f.id} className={cn("card flex items-center gap-3 p-3.5", isSel && "ring-2 ring-accent")}>
                    <input type="checkbox" className="checkbox" aria-label={`Select ${f.name}`} checked={isSel} onChange={() => toggle(f.id)} />
                    <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setOpenId(f.id)}>
                      <Avatar name={f.name} size={40} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">
                          <span className="mr-1.5 text-faint tabular">#{f.rank}</span>
                          {f.name}
                        </span>
                        <span className="block truncate text-[13px] text-muted">
                          {f.startupName} · {f.city}
                        </span>
                        <span className="mt-1.5 block">
                          <WhyChips why={f.match.why.slice(0, 2)} />
                        </span>
                      </span>
                      <MatchRing score={f.match.totalScore} size={40} />
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="card hidden overflow-hidden md:block">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="w-12">
                      <input type="checkbox" className="checkbox" aria-label="Select everyone on this page" checked={allShownSelected} onChange={toggleAll} />
                    </th>
                    <th className="hidden w-14 sm:table-cell">#</th>
                    <th>Person</th>
                    <th>Startup</th>
                    <th className="hidden lg:table-cell">City</th>
                    <th>Why relevant</th>
                    <th className="w-16 text-right">Match</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((f, k) => {
                    const isSel = selected.has(f.id);
                    return (
                      <motion.tr
                        key={f.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(k, 14) * 0.025, duration: 0.3, ease: easeOut }}
                        data-selected={isSel}
                        className="cursor-pointer"
                        onClick={() => setOpenId(f.id)}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" className="checkbox" aria-label={`Select ${f.name}`} checked={isSel} onChange={() => toggle(f.id)} />
                        </td>
                        <td className="hidden font-display text-[16px] font-bold text-faint tabular sm:table-cell">{f.rank}</td>
                        <td>
                          <div className="flex items-center gap-3">
                            <Avatar name={f.name} size={38} />
                            <div className="min-w-0">
                              <div className="truncate font-semibold">{f.name}</div>
                              <div className="max-w-[200px] truncate text-[13px] text-muted">{f.role}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="font-semibold">{f.startupName}</div>
                          <div className="text-[13px] text-muted">
                            {SECTOR_EMOJI[f.sector]} {f.sector} · {f.stage}
                          </div>
                        </td>
                        <td className="hidden text-ink-2 lg:table-cell">{f.city}</td>
                        <td className="min-w-[260px] max-w-[460px] whitespace-normal py-2">
                          <WhyChips why={f.match.why} />
                        </td>
                        <td className="text-right">
                          <span className="inline-flex">
                            <MatchRing score={f.match.totalScore} size={40} />
                          </span>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {items.length === 0 && <div className="card px-6 py-16 text-center text-[15px] text-muted md:mt-0">Nobody matches these filters.</div>}
            {data && <Pager page={data.page} pageCount={data.pageCount} total={data.total} pageSize={data.pageSize} onPage={setPage} />}
          </div>
        )}
      </div>

      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0, x: "-50%" }}
            animate={{ y: 0, opacity: 1, x: "-50%" }}
            exit={{ y: 80, opacity: 0, x: "-50%" }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            className="fixed bottom-8 left-1/2 z-30 flex items-center gap-2 whitespace-nowrap rounded-full bg-ink py-2 pl-5 pr-2 text-[15px] text-white shadow-[var(--lift)] max-md:bottom-20 sm:gap-3 sm:pl-6"
            role="region"
            aria-label="Selection"
          >
            <span className="font-semibold tabular">
              <motion.span key={selectedIds.length} initial={{ scale: 1.4 }} animate={{ scale: 1 }} className="inline-block">
                {selectedIds.length}
              </motion.span>{" "}
              selected
            </span>
            <button type="button" className="btn btn-sm text-white/70 hover:text-white" onClick={() => onSelectedChange([])}>
              Clear
            </button>
            <button type="button" className="btn btn-primary" onClick={() => onGenerate(selectedIds)}>
              <Sparkles className="h-4 w-4" /> Write {selectedIds.length === 1 ? "email" : "emails"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={open.name}>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-[rgb(15_26_46/0.35)] backdrop-blur-sm"
              onClick={() => closeModal()}
            />
            <motion.div
              initial={{ opacity: 0, y: 40, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 30, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 340, damping: 30 }}
              className="relative flex max-h-[92dvh] w-full max-w-[980px] flex-col overflow-hidden rounded-t-[var(--r-xl)] bg-surface shadow-[var(--lift)] sm:max-h-[88vh] sm:rounded-[var(--r-xl)]"
            >
              {/* Own row, so it never overlaps the profile or floats over scrolled content */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-rule bg-surface px-3 py-2 sm:px-5">
                <span className="text-[13px] font-semibold text-muted tabular">
                  Rank #{open.rank} <span className="font-normal text-faint">of {summary?.ranked ?? "…"}</span>
                </span>
                <div className="flex items-center gap-0.5">
                  {loading && <WorkingDots className="mr-2 text-accent" />}
                  <button type="button" className="icon-btn" aria-label="Previous person" disabled={!canPrev || loading} onClick={goPrev}>
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button type="button" className="icon-btn" aria-label="Next person" disabled={!canNext || loading} onClick={goNext}>
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <span className="mx-1 h-5 w-px bg-rule" aria-hidden="true" />
                  <button type="button" className="icon-btn" aria-label="Close" onClick={() => closeModal()}>
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
                <AnimatePresence mode="wait">
                  <motion.div key={open.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                    <PersonPanel founder={open} onVerified={onVerified} layout="modal" />
                  </motion.div>
                </AnimatePresence>
              </div>
              <div className="flex items-center gap-2 border-t border-rule bg-surface px-4 py-3 sm:px-8">
                <span className="hidden text-[12.5px] text-faint sm:inline">
                  <kbd className="rounded border border-rule-2 px-1">←</kbd> <kbd className="rounded border border-rule-2 px-1">→</kbd> to browse
                </span>
                <div className="ml-auto flex w-full gap-2 sm:w-auto">
                  <button type="button" className="btn btn-secondary flex-1 sm:flex-none" onClick={() => toggle(open.id)}>
                    {selected.has(open.id) ? "Unselect" : "Add to selection"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary flex-1 sm:flex-none"
                    onClick={() => {
                      closeModal();
                      onGenerate([open.id]);
                    }}
                  >
                    <Sparkles className="h-4 w-4" /> Write email
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
