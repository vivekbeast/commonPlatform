"use client";

import { motion } from "motion/react";
import { CalendarDays, Inbox, KanbanSquare, Mail, UserRound, Users } from "lucide-react";
import { AccountMenu } from "./AccountMenu";
import { AuthenticatedUser } from "@/types/outreach";
import { LogoMark, cn } from "./ui";

export type AppView = "people" | "messages" | "calendar" | "tracker" | "alerts" | "profile";

interface RailProps {
  view: AppView;
  onChange: (v: AppView) => void;
  counts: Partial<Record<AppView, number>>;
  user: AuthenticatedUser;
  onSignOut: () => void;
  onHome: () => void;
}

const ITEMS: { id: AppView; label: string; icon: typeof Users; soon?: boolean }[] = [
  { id: "people", label: "People", icon: Users },
  { id: "messages", label: "Messages", icon: Mail },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "tracker", label: "Tracker", icon: KanbanSquare },
  { id: "alerts", label: "Job alerts", icon: Inbox, soon: true },
  { id: "profile", label: "Profile", icon: UserRound },
];

export function Rail({ view, onChange, counts, user, onSignOut, onHome }: RailProps) {
  return (
    <nav
      aria-label="Main"
      className="z-30 flex shrink-0 items-center gap-1 bg-surface max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:h-16 max-md:justify-around max-md:border-t max-md:border-rule md:h-screen md:w-[88px] md:flex-col md:border-r md:border-rule md:py-5"
    >
      <button type="button" className="mb-5 hidden rounded-full p-1 transition-transform hover:rotate-12 md:block" aria-label="Home" onClick={onHome}>
        <LogoMark size={34} />
      </button>
      {ITEMS.map((item) => {
        const active = view === item.id;
        const count = counts[item.id] ?? 0;
        return (
          <button
            key={item.id}
            type="button"
            aria-label={item.label}
            aria-current={active ? "page" : undefined}
            onClick={() => onChange(item.id)}
            className={cn(
              "relative flex w-[72px] flex-col items-center gap-1 rounded-[var(--r-md)] py-2 text-[11.5px] font-semibold transition-colors max-md:w-auto max-md:px-2",
              active ? "text-accent" : "text-muted hover:text-ink"
            )}
          >
            {active && (
              <motion.span
                layoutId="rail-active"
                className="absolute inset-0 rounded-[var(--r-md)] bg-accent-soft"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">
              <item.icon className="h-[22px] w-[22px]" />
              {count > 0 && (
                <motion.span
                  key={count}
                  initial={{ scale: 0.4 }}
                  animate={{ scale: 1 }}
                  className="absolute -right-2.5 -top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[10.5px] font-bold text-white tabular"
                >
                  {count > 99 ? "99+" : count}
                </motion.span>
              )}
              {item.soon && <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-peach" />}
            </span>
            <span className="relative max-md:hidden">{item.label}</span>
          </button>
        );
      })}
      <div className="hidden flex-1 md:block" />
      <div className="hidden md:block">
        <AccountMenu user={user} placement="rail" onProfile={() => onChange("profile")} onSignOut={onSignOut} />
      </div>
    </nav>
  );
}
