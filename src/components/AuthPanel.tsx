"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { AuthenticatedUser } from "@/types/outreach";
import { WorkingDots, cn } from "./ui";

interface AuthPanelProps {
  initialMode?: "register" | "login";
  googleEnabled: boolean;
  defaultName?: string;
  defaultEmail?: string;
  onSignedIn: (user: AuthenticatedUser) => void;
  /** Called before redirecting to Google, so the caller can stash unsaved state. */
  onBeforeGoogle?: () => void;
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function AuthPanel({
  initialMode = "register",
  googleEnabled,
  defaultName = "",
  defaultEmail = "",
  onSignedIn,
  onBeforeGoogle,
}: AuthPanelProps) {
  const [mode, setMode] = useState(initialMode);
  const [fullName, setFullName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strongEnough = password.length >= 8 && /[a-z]/i.test(password) && /\d/.test(password);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(mode === "register" ? { fullName, email, password } : { email, password }),
      });
      const data = (await res.json()) as { user?: AuthenticatedUser; error?: string };
      if (res.status === 409 && mode === "register") {
        setMode("login");
        setError("You already have an account. Enter your password to log in.");
        return;
      }
      if (!res.ok || !data.user) {
        setError(data.error || "That didn't work. Try again?");
        return;
      }
      setPassword("");
      onSignedIn(data.user);
    } catch {
      setError("Connection hiccup. Try again?");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card w-full max-w-[420px] p-7">
      <div className="segmented w-full" role="tablist">
        {(["register", "login"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            aria-pressed={mode === m}
            className="flex-1"
            onClick={() => {
              setMode(m);
              setError(null);
            }}
          >
            {m === "register" ? "Create account" : "Log in"}
          </button>
        ))}
      </div>

      {googleEnabled && (
        <>
          <a href="/api/auth/google" onClick={onBeforeGoogle} className="btn btn-secondary btn-lg mt-6 w-full">
            <GoogleIcon /> Continue with Google
          </a>
          <div className="my-5 flex items-center gap-3 text-[12.5px] text-faint">
            <span className="h-px flex-1 bg-rule" /> or with email <span className="h-px flex-1 bg-rule" />
          </div>
        </>
      )}

      <form onSubmit={submit} className={cn("space-y-4", !googleEnabled && "mt-6")}>
        <AnimatePresence initial={false}>
          {mode === "register" && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <label className="label" htmlFor="au-name">
                Name
              </label>
              <input
                id="au-name"
                className="field"
                required={mode === "register"}
                minLength={2}
                value={fullName}
                autoComplete="name"
                onChange={(e) => setFullName(e.target.value)}
              />
            </motion.div>
          )}
        </AnimatePresence>
        <div>
          <label className="label" htmlFor="au-email">
            Email
          </label>
          <input id="au-email" type="email" required className="field" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="au-pass">
            Password
          </label>
          <div className="relative">
            <input
              id="au-pass"
              type={show ? "text" : "password"}
              required
              minLength={8}
              className="field pr-12"
              value={password}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="icon-btn absolute right-1 top-1/2 -translate-y-1/2"
              aria-label={show ? "Hide password" : "Show password"}
              onClick={() => setShow((v) => !v)}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {mode === "register" && password && (
            <div className="mt-2 flex items-center gap-2 text-[12.5px]">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-2">
                <motion.span
                  className="block h-full rounded-full"
                  animate={{
                    width: strongEnough ? (password.length >= 12 ? "100%" : "70%") : "30%",
                    background: strongEnough ? "var(--mint)" : "var(--peach)",
                  }}
                />
              </span>
              <span className={strongEnough ? "text-mint" : "text-muted"}>
                {strongEnough ? "Good" : "8+ chars, a letter and a number"}
              </span>
            </div>
          )}
        </div>

        {error && (
          <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="alert" className="text-[13.5px] font-medium text-rose">
            {error}
          </motion.p>
        )}

        <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
          {busy && <WorkingDots />}
          {mode === "register" ? "Create account & see matches" : "Log in"}
        </button>
      </form>
      <p className="mt-5 flex items-center justify-center gap-1.5 text-[12.5px] text-muted">
        <Lock className="h-3.5 w-3.5" /> One device at a time: signing in here signs you out elsewhere.
      </p>
    </div>
  );
}
