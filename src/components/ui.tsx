"use client";

import { useEffect, useState } from "react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { clsx } from "clsx";

export const cn = clsx;

/** Two overlapping circles: the overlap is the "common ground". */
export function LogoMark({ size = 28, onSky = false }: { size?: number; onSky?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="12" cy="16" r="9" fill={onSky ? "rgb(255 255 255 / 0.55)" : "var(--sky-2)"} />
      <circle cx="20" cy="16" r="9" fill={onSky ? "rgb(255 255 255 / 0.85)" : "var(--sky-3)"} />
      <path d="M16 8.1a9 9 0 0 1 0 15.8a9 9 0 0 1 0-15.8z" fill={onSky ? "white" : "var(--accent-2)"} />
    </svg>
  );
}

export function Logo({ size = 28, onSky = false }: { size?: number; onSky?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", onSky && "text-white")}>
      <LogoMark size={size} onSky={onSky} />
      <span className="font-display text-[20px] font-bold tracking-[-0.04em] max-sm:hidden">commonground</span>
    </span>
  );
}

const AVATAR_TINTS = [
  ["#e6f0fe", "#1f66d6"],
  ["#fff0e6", "#b9541b"],
  ["#e1f6ec", "#0c7a4c"],
  ["#efeaff", "#5b3fe0"],
  ["#ffe9f3", "#b0256f"],
  ["#e8f6ff", "#08739e"],
];

export function initials(name: string): string {
  const parts = name.replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, "").trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = AVATAR_TINTS[hash % AVATAR_TINTS.length];
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold"
      style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  );
}

export function WorkingDots({ className }: { className?: string }) {
  return (
    <span className={cn("dots-grid", className)} aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} style={{ animationDelay: `${((i % 3) + Math.floor(i / 3)) * 110}ms` }} />
      ))}
    </span>
  );
}

/** Circular score that draws itself in. */
export function MatchRing({ score, size = 40 }: { score: number; size?: number }) {
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = score >= 50 ? "var(--accent)" : score >= 30 ? "var(--sky-2)" : "var(--faint)";
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }} title={`Match ${score}/100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--paper-2)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.min(100, score) / 100) }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-[12.5px] font-bold tabular">
        {score}
      </span>
    </span>
  );
}

/** Number that counts up when it appears or changes. */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const mv = useMotionValue(0);
  const rounded = useTransform(mv, (v) => Math.round(v));
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    const controls = animate(mv, value, { duration: 0.9, ease: [0.16, 1, 0.3, 1] });
    const unsub = rounded.on("change", setDisplay);
    return () => {
      controls.stop();
      unsub();
    };
  }, [value, mv, rounded]);
  return <span className={cn("tabular", className)}>{display}</span>;
}

export const springy = { type: "spring", stiffness: 420, damping: 32 } as const;
export const easeOut = [0.16, 1, 0.3, 1] as const;
