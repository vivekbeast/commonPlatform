"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Plus, X } from "lucide-react";
import { StartupSector, UserBackground } from "@/types/outreach";
import { cn } from "./ui";

export const SECTORS: StartupSector[] = [
  "AI & Agents",
  "DevTools & Infra",
  "Fintech",
  "B2B SaaS",
  "DeepTech & Climate",
  "Consumer & Health",
];
export const SECTOR_EMOJI: Record<StartupSector, string> = {
  "AI & Agents": "🤖",
  "DevTools & Infra": "🛠️",
  Fintech: "💸",
  "B2B SaaS": "📊",
  "DeepTech & Climate": "🚀",
  "Consumer & Health": "🫶",
};
export const CITIES = ["Any", "Bengaluru", "Mumbai", "Chennai", "Gurugram"];
export const ROLE_PRESETS = [
  "Full-stack engineer",
  "Frontend engineer",
  "Backend engineer",
  "AI/ML engineer",
  "Product engineer",
  "Product manager",
  "Founder's office",
  "Designer",
];

/** Chips with remove buttons plus an input that adds on Enter or comma. */
export function TagInput({
  label,
  values,
  onChange,
  placeholder,
}: {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState("");
  const id = `tag-${label.replace(/\W+/g, "-").toLowerCase()}`;
  function commit() {
    const parts = draft
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean)
      .filter((p) => !values.some((v) => v.toLowerCase() === p.toLowerCase()));
    if (parts.length) onChange([...values, ...parts]);
    setDraft("");
  }
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div
        className="flex min-h-[46px] flex-wrap items-center gap-1.5 rounded-[var(--r-sm)] bg-surface p-2"
        style={{ boxShadow: "inset 0 0 0 1.5px var(--rule-2)" }}
      >
        <AnimatePresence initial={false}>
          {values.map((v) => (
            <motion.span
              key={v}
              layout
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              // Long values (full college names) wrap inside the chip instead of spilling out.
              className="chip chip-accent h-auto min-h-[26px] max-w-full whitespace-normal break-words py-1 leading-snug"
            >
              <span className="min-w-0">{v}</span>
              <button
                type="button"
                className="-mr-1 rounded-full p-0.5 opacity-60 hover:opacity-100"
                aria-label={`Remove ${v}`}
                onClick={() => onChange(values.filter((x) => x !== v))}
              >
                <X className="h-3 w-3" />
              </button>
            </motion.span>
          ))}
        </AnimatePresence>
        <input
          id={id}
          className="min-w-[120px] flex-1 bg-transparent px-1.5 text-[14.5px] outline-none placeholder:text-faint"
          value={draft}
          placeholder={values.length ? "Add more" : placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              commit();
            } else if (e.key === "Backspace" && !draft && values.length) {
              onChange(values.slice(0, -1));
            }
          }}
          onBlur={commit}
        />
      </div>
    </div>
  );
}

export function ListInput({
  label,
  values,
  onChange,
  placeholder,
}: {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  return (
    <div>
      <span className="label">{label}</span>
      <div className="space-y-2">
        {values.map((v, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <input
              className="field"
              value={v}
              aria-label={`${label} ${i + 1}`}
              onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value : x)))}
            />
            <button
              type="button"
              className="icon-btn"
              aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}
              onClick={() => onChange(values.filter((_, j) => j !== i))}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost btn-sm -ml-1" onClick={() => onChange([...values, ""])}>
          <Plus className="h-4 w-4" /> {values.length ? "Add another" : placeholder}
        </button>
      </div>
    </div>
  );
}

export function RolePicker({ profile, onChange }: { profile: UserBackground; onChange: (p: UserBackground) => void }) {
  return (
    <div>
      <div className="flex flex-wrap justify-center gap-2.5">
        {ROLE_PRESETS.map((r) => (
          <motion.button
            key={r}
            type="button"
            whileTap={{ scale: 0.94 }}
            className="toggle"
            aria-pressed={profile.targetRole === r}
            onClick={() => onChange({ ...profile, targetRole: profile.targetRole === r ? "" : r })}
          >
            {r}
          </motion.button>
        ))}
      </div>
      <input
        className="field mx-auto mt-4 block max-w-sm text-center"
        placeholder="…or type your own"
        aria-label="Custom role"
        value={ROLE_PRESETS.includes(profile.targetRole) ? "" : profile.targetRole}
        onChange={(e) => onChange({ ...profile, targetRole: e.target.value })}
      />
    </div>
  );
}

export function PlacePicker({ profile, onChange }: { profile: UserBackground; onChange: (p: UserBackground) => void }) {
  return (
    <div className="space-y-8">
      <div>
        <span className="label text-center">Sectors you'd enjoy (pick any)</span>
        {/* Tiles size to their container, so they never squeeze "DeepTech & Climate" out of the box */}
        <div className="grid gap-2.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
          {SECTORS.map((s) => {
            const on = profile.preferredSectors.includes(s);
            return (
              <motion.button
                key={s}
                type="button"
                whileTap={{ scale: 0.95 }}
                aria-pressed={on}
                onClick={() =>
                  onChange({
                    ...profile,
                    preferredSectors: on ? profile.preferredSectors.filter((x) => x !== s) : [...profile.preferredSectors, s],
                  })
                }
                className={cn(
                  "flex min-h-[64px] min-w-0 items-center gap-2.5 rounded-[var(--r-md)] px-3.5 py-2 text-left text-[14.5px] font-semibold leading-tight transition-all",
                  on ? "bg-accent text-white shadow-[var(--glow)]" : "bg-surface text-ink-2 hover:text-ink"
                )}
                style={on ? undefined : { boxShadow: "inset 0 0 0 1.5px var(--rule-2)" }}
              >
                <span className="shrink-0 text-[22px]">{SECTOR_EMOJI[s]}</span>
                <span className="min-w-0 break-words">{s}</span>
              </motion.button>
            );
          })}
        </div>
      </div>
      <div>
        <span className="label text-center">City</span>
        <div className="flex flex-wrap justify-center gap-2.5">
          {CITIES.map((c) => (
            <button
              key={c}
              type="button"
              className="toggle"
              aria-pressed={(profile.preferredCity || "Any") === c}
              onClick={() => onChange({ ...profile, preferredCity: c })}
            >
              {c === "Any" ? "Anywhere 🌏" : c}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function FactsEditor({ profile, onChange }: { profile: UserBackground; onChange: (p: UserBackground) => void }) {
  const set = (patch: Partial<UserBackground>) => onChange({ ...profile, ...patch });
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="pf-name">
          Your name
        </label>
        <input id="pf-name" className="field" value={profile.fullName} placeholder="Used to sign your emails" onChange={(e) => set({ fullName: e.target.value })} />
      </div>
      <div>
        <label className="label" htmlFor="pf-email">
          Your email
        </label>
        <input id="pf-email" type="email" className="field" value={profile.email} placeholder="Test emails land here" onChange={(e) => set({ email: e.target.value })} />
      </div>
      <div>
        <label className="label" htmlFor="pf-current">
          What you do now
        </label>
        <input
          id="pf-current"
          className="field"
          value={profile.currentRole}
          placeholder="e.g. Final-year CS student"
          onChange={(e) => set({ currentRole: e.target.value })}
        />
      </div>
      <div>
        <label className="label" htmlFor="pf-link">
          Portfolio or GitHub link
        </label>
        <input
          id="pf-link"
          type="url"
          className="field"
          value={profile.portfolioUrl ?? ""}
          placeholder="https://github.com/you"
          onChange={(e) => set({ portfolioUrl: e.target.value })}
        />
      </div>
      <TagInput label="Education" values={profile.education} placeholder="e.g. IIT Bombay" onChange={(education) => set({ education })} />
      <TagInput label="Companies you've worked at" values={profile.pastCompanies} placeholder="e.g. Razorpay" onChange={(pastCompanies) => set({ pastCompanies })} />
      <div className="sm:col-span-2">
        <TagInput label="Skills" values={profile.skills} placeholder="e.g. React, Python" onChange={(skills) => set({ skills })} />
      </div>
      <div className="sm:col-span-2">
        <ListInput label="Projects" values={profile.projects} placeholder="Add a project" onChange={(projects) => set({ projects })} />
      </div>
    </div>
  );
}
