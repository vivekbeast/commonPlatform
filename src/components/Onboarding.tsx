"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, FileText, Lock, Upload, X } from "lucide-react";
import { saveCv } from "@/lib/cv-store";
import { AuthenticatedUser, UserBackground } from "@/types/outreach";
import { AuthPanel } from "./AuthPanel";
import { FactsEditor, PlacePicker, RolePicker } from "./ProfileEditor";
import { CountUp, Logo, WorkingDots, cn, easeOut } from "./ui";

interface OnboardingProps {
  profile: UserBackground;
  signedIn: boolean;
  googleEnabled: boolean;
  onProfileChange: (p: UserBackground) => void;
  onSignedIn: (user: AuthenticatedUser) => void;
  onBeforeGoogle: () => void;
  onDone: () => void;
  onExit: () => void;
  onLogIn: () => void;
  signedInEmail?: string;
}

const TITLES = [
  { h: "Hey, drop your resume.", sub: "PDF or text. We only read it to find your common ground." },
  { h: "What role are you after?", sub: "This shapes the ranking and the ask in each email." },
  { h: "Where would you love to work?", sub: "Pick a few. You can change this later." },
  { h: "Here's what we picked up.", sub: "Emails only use what's here, so fix anything that's off." },
  { h: "Your matches are ready.", sub: "Create a free account to see who they are." },
];

interface Teaser {
  founderCount: number;
  startupCount: number;
  sharedCount: number;
  strongCount: number;
  roleCount: number;
  top: { sector: string; connection: string | null; score: number }[];
}

function Gate({
  profile,
  googleEnabled,
  onSignedIn,
  onBeforeGoogle,
}: {
  profile: UserBackground;
  googleEnabled: boolean;
  onSignedIn: (u: AuthenticatedUser) => void;
  onBeforeGoogle: () => void;
}) {
  const [teaser, setTeaser] = useState<Teaser | null>(null);
  useEffect(() => {
    void fetch("/api/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile }),
    })
      .then((r) => r.json() as Promise<Teaser>)
      .then(setTeaser)
      .catch(() => {});
  }, [profile]);

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1fr_420px]">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="display text-[88px] text-accent">{teaser ? <CountUp value={teaser.strongCount} /> : "…"}</span>
          <span className="font-display text-[26px] font-bold tracking-[-0.03em]">founders are a strong fit for you</span>
        </div>
        <p className="mt-1 text-[15px] text-muted">
          They hire for your role and use your stack.{" "}
          {teaser ? `${teaser.roleCount} hire for your role, ${teaser.sharedCount} share your background, out of ${teaser.founderCount} founders.` : ""}{" "}
          Your top three:
        </p>
        <div className="mt-6 space-y-3">
          {(teaser?.top ?? [null, null, null]).map((t, k) => (
            <motion.div
              key={k}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1 + k * 0.1, ease: easeOut, duration: 0.5 }}
              className="card flex items-center gap-4 p-4"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft font-display text-[18px] font-bold text-accent">
                {k + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="select-none font-display text-[18px] font-bold blur-[6px]" aria-hidden="true">
                  Hidden Founder Name
                </div>
                <div className="text-[13.5px] text-muted">
                  Founder ·{" "}
                  <b className="inline-block select-none text-ink-2 blur-[5px]" aria-hidden="true">
                    {t ? "Startup name" : "…"}
                  </b>{" "}
                  · {t?.sector ?? ""}
                </div>
              </div>
              {t?.connection && <span className="chip chip-accent hidden sm:inline-flex">{t.connection}</span>}
              <Lock className="h-4 w-4 text-faint" />
            </motion.div>
          ))}
        </div>
      </div>
      <AuthPanel
        googleEnabled={googleEnabled}
        defaultName={profile.fullName}
        defaultEmail={profile.email}
        onSignedIn={onSignedIn}
        onBeforeGoogle={onBeforeGoogle}
      />
    </div>
  );
}

export function Onboarding({
  profile,
  signedIn,
  googleEnabled,
  onProfileChange,
  onSignedIn,
  onBeforeGoogle,
  onDone,
  onExit,
  onLogIn,
  signedInEmail,
}: OnboardingProps) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [mode, setMode] = useState<"file" | "text">("file");
  const [pasted, setPasted] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [found, setFound] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const totalSteps = signedIn ? 4 : 5;

  function go(next: number) {
    setDir(next > step ? 1 : -1);
    setStep(next);
  }

  async function parse(payload: { file?: File; text?: string }) {
    setError(null);
    setParsing(true);
    setFound([]);
    try {
      let res: Response;
      if (payload.file) {
        const form = new FormData();
        form.append("file", payload.file);
        res = await fetch("/api/parse-cv", { method: "POST", body: form });
        void saveCv(payload.file).catch(() => {});
      } else {
        res = await fetch("/api/parse-cv", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: payload.text }),
        });
      }
      const data = (await res.json()) as { profile?: UserBackground; error?: string };
      if (!res.ok || !data.profile) {
        setError(data.error || "We couldn't read that one. Try pasting the text?");
        setParsing(false);
        return;
      }
      const p = data.profile;
      onProfileChange({
        ...p,
        portfolioUrl: profile.portfolioUrl || "",
        targetRole: profile.targetRole || p.targetRole,
        preferredCity: profile.preferredCity !== "Any" ? profile.preferredCity : p.preferredCity,
        preferredSectors: profile.preferredSectors.length ? profile.preferredSectors : p.preferredSectors,
      });
      // Show what we actually found, then move on.
      setFound([...p.education, ...p.pastCompanies, ...p.skills.slice(0, 5)].slice(0, 9));
      setTimeout(() => {
        setParsing(false);
        go(1);
      }, 1700);
    } catch {
      setError("Connection hiccup. Try again?");
      setParsing(false);
    }
  }

  function takeFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(pdf|txt|md)$/i.test(file.name)) {
      setError("PDF or .txt please.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("That file is over 5 MB.");
      return;
    }
    setFileName(file.name);
    void parse({ file });
  }

  useEffect(() => {
    if (step !== 0) return;
    const over = (e: DragEvent) => {
      e.preventDefault();
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      takeFile(e.dataTransfer?.files?.[0]);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const hasFacts = profile.skills.length + profile.education.length + profile.projects.length + profile.pastCompanies.length > 0;
  const wide = step === 3 || step === 4;

  return (
    <div className="sky-soft flex min-h-screen flex-col">
      <header className="mx-auto grid w-full max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 pt-5 sm:px-6 sm:pt-6">
        <Logo />
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {Array.from({ length: totalSteps }, (_, k) => (
            <motion.span
              key={k}
              className="h-2 rounded-full"
              animate={{ width: k === step ? 28 : 8, background: k <= step ? "var(--accent)" : "var(--rule-2)" }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
            />
          ))}
        </div>
        <div className="flex items-center justify-end gap-1">
          {signedIn ? (
            <span className="chip max-w-[200px] truncate max-sm:hidden" title={signedInEmail}>
              Signed in · {signedInEmail}
            </span>
          ) : (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onLogIn}>
              <span className="max-sm:hidden">Have an account?</span> Log in
            </button>
          )}
          <button type="button" className="icon-btn" aria-label="Exit" onClick={onExit}>
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>
      <p className="sr-only" aria-live="polite">
        Step {step + 1} of {totalSteps}
      </p>

      <main className={cn("mx-auto flex w-full flex-1 flex-col px-4 pb-12 pt-[6vh] sm:px-6 sm:pt-[7vh]", wide ? "max-w-5xl" : "max-w-[720px]")}>
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -40 }}
            transition={{ duration: 0.35, ease: easeOut }}
          >
            {step !== 4 && (
              <div className="text-center">
                <h1 className="display text-[36px] sm:text-[60px]">{TITLES[step].h}</h1>
                <p className="mt-3 text-[16px] text-muted">{TITLES[step].sub}</p>
              </div>
            )}
            {step === 4 && (
              <div className="mb-8">
                <h1 className="display text-[36px] sm:text-[56px]">{TITLES[4].h}</h1>
                <p className="mt-2 text-[16px] text-muted">{TITLES[4].sub}</p>
              </div>
            )}

            <div className="mt-10">
              {step === 0 && (
                <div>
                  {mode === "file" ? (
                    parsing || fileName ? (
                      <div className="card relative overflow-hidden p-6">
                        {parsing && (
                          <span className="scanline pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-transparent via-[rgb(47_124_240/0.12)] to-transparent" />
                        )}
                        <div className="flex items-center gap-4">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
                            <FileText className="h-5 w-5" />
                          </span>
                          <span className="flex-1 truncate text-[16px] font-semibold">{fileName}</span>
                          {parsing ? (
                            <span className="flex items-center gap-2 text-[14px] text-accent">
                              <WorkingDots /> {found.length ? "Got it" : "Reading"}
                            </span>
                          ) : (
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFileName(null)}>
                              Choose another
                            </button>
                          )}
                        </div>
                        {found.length > 0 && (
                          <div className="mt-5 flex flex-wrap gap-2">
                            {found.map((f, k) => (
                              <motion.span
                                key={f}
                                initial={{ opacity: 0, scale: 0.6, y: 6 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                transition={{ delay: k * 0.08, type: "spring", stiffness: 500, damping: 24 }}
                                className="chip chip-accent"
                              >
                                {f}
                              </motion.span>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <motion.button
                        type="button"
                        whileHover={{ y: -3 }}
                        whileTap={{ scale: 0.99 }}
                        onClick={() => inputRef.current?.click()}
                        className={cn(
                          "flex w-full flex-col items-center gap-4 rounded-[var(--r-xl)] px-6 py-14 text-center transition-colors",
                          dragging ? "bg-accent-soft" : "bg-surface"
                        )}
                        style={{
                          outline: `2px dashed ${dragging ? "var(--accent)" : "var(--rule-2)"}`,
                          outlineOffset: -2,
                          boxShadow: "var(--soft)",
                        }}
                      >
                        <motion.span
                          animate={dragging ? { y: -6, scale: 1.1 } : { y: [0, -6, 0] }}
                          transition={dragging ? { type: "spring" } : { repeat: Infinity, duration: 2.4, ease: "easeInOut" }}
                          className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-white shadow-[var(--glow)]"
                        >
                          <Upload className="h-7 w-7" />
                        </motion.span>
                        <span>
                          <span className="block font-display text-[22px] font-bold tracking-[-0.03em]">
                            {dragging ? "Let it go!" : "Drag and drop anywhere"}
                          </span>
                          <span className="mt-1 block text-[15px] text-muted">
                            or <span className="font-semibold text-accent underline underline-offset-4">browse</span> for a PDF
                          </span>
                        </span>
                      </motion.button>
                    )
                  ) : (
                    <div>
                      <textarea
                        className="field"
                        rows={9}
                        autoFocus
                        value={pasted}
                        aria-label="Resume text"
                        placeholder="Paste your resume, or a few lines: where you studied, where you've worked, what you build with, one or two projects."
                        onChange={(e) => setPasted(e.target.value)}
                      />
                      <div className="mt-4 flex justify-end">
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={parsing || pasted.trim().length < 20}
                          onClick={() => void parse({ text: pasted })}
                        >
                          {parsing ? <WorkingDots /> : null}
                          {parsing ? "Reading" : "Continue"} <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                      {found.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {found.map((f, k) => (
                            <motion.span key={f} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: k * 0.08 }} className="chip chip-accent">
                              {f}
                            </motion.span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".pdf,.txt,.md,application/pdf,text/plain"
                    className="hidden"
                    onChange={(e) => takeFile(e.target.files?.[0])}
                  />
                  {error && (
                    <p role="alert" className="mt-4 text-center text-[14px] font-medium text-rose">
                      {error}
                    </p>
                  )}
                  <p className="mt-7 text-center text-[14px] text-muted">
                    {mode === "file" ? (
                      <>
                        No PDF handy?{" "}
                        <button type="button" className="font-semibold text-accent underline underline-offset-4" onClick={() => setMode("text")}>
                          Paste text instead
                        </button>
                      </>
                    ) : (
                      <button type="button" className="font-semibold text-accent underline underline-offset-4" onClick={() => setMode("file")}>
                        Upload a PDF instead
                      </button>
                    )}
                  </p>
                </div>
              )}

              {step === 1 && <RolePicker profile={profile} onChange={onProfileChange} />}
              {step === 2 && <PlacePicker profile={profile} onChange={onProfileChange} />}
              {step === 3 && (
                <div className="card p-6 sm:p-8">
                  <FactsEditor profile={profile} onChange={onProfileChange} />
                </div>
              )}
              {step === 4 && (
                <Gate profile={profile} googleEnabled={googleEnabled} onSignedIn={onSignedIn} onBeforeGoogle={onBeforeGoogle} />
              )}
            </div>

            {step > 0 && step < 4 && (
              <div className="mt-10 flex items-center justify-between">
                <button type="button" className="btn btn-ghost" onClick={() => go(step - 1)}>
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  disabled={step === 3 && !hasFacts}
                  onClick={() => (step === 3 ? (signedIn ? onDone() : go(4)) : go(step + 1))}
                >
                  {step === 3 ? (signedIn ? "Find my people" : "See my matches") : "Continue"} <ArrowRight className="h-5 w-5" />
                </button>
              </div>
            )}
            {step === 4 && (
              <button type="button" className="btn btn-ghost mt-8" onClick={() => go(3)}>
                <ArrowLeft className="h-4 w-4" /> Back to my details
              </button>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
