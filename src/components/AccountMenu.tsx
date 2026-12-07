"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LogOut, UserRound } from "lucide-react";
import { AuthenticatedUser } from "@/types/outreach";
import { Avatar, cn } from "./ui";

interface AccountMenuProps {
  user: AuthenticatedUser;
  onProfile: () => void;
  onSignOut: () => void;
  /** "rail" = desktop sidebar (opens upward), "corner" = mobile top-right (opens downward). */
  placement: "rail" | "corner";
}

/** Always-visible "who am I signed in as" + log out, so the session is never a mystery. */
export function AccountMenu({ user, onProfile, onSignOut, placement }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const first = (user.fullName || user.email).split(/[\s@]/)[0];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex items-center gap-2 rounded-full transition-colors",
          placement === "rail" ? "flex-col gap-1 rounded-[var(--r-md)] px-2 py-2 hover:bg-paper-2" : "bg-surface p-1 pr-3 shadow-[var(--soft)]"
        )}
      >
        <Avatar name={user.fullName || user.email} size={placement === "rail" ? 38 : 32} />
        <span className={cn("max-w-[72px] truncate font-semibold", placement === "rail" ? "text-[11.5px] text-muted" : "text-[13px]")}>{first}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: placement === "rail" ? 8 : -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: placement === "rail" ? 8 : -8, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className={cn(
              "card absolute z-50 w-[240px] overflow-hidden p-1.5 shadow-[var(--lift)]",
              placement === "rail" ? "bottom-0 left-[calc(100%+10px)]" : "right-0 top-[calc(100%+8px)]"
            )}
          >
            <div className="px-3 py-2.5">
              <div className="truncate text-[14px] font-semibold">{user.fullName || "Signed in"}</div>
              <div className="truncate text-[12.5px] text-muted">{user.email}</div>
            </div>
            <div className="my-1 h-px bg-rule" />
            <button type="button" role="menuitem" className="flex w-full items-center gap-2.5 rounded-[var(--r-sm)] px-3 py-2.5 text-left text-[14px] hover:bg-paper-2" onClick={() => { setOpen(false); onProfile(); }}>
              <UserRound className="h-4 w-4" /> Your profile
            </button>
            <button type="button" role="menuitem" className="flex w-full items-center gap-2.5 rounded-[var(--r-sm)] px-3 py-2.5 text-left text-[14px] text-rose hover:bg-[var(--rose-soft)]" onClick={() => { setOpen(false); onSignOut(); }}>
              <LogOut className="h-4 w-4" /> Log out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
