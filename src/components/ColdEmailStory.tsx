"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Ban, Bot, Building2, CalendarCheck, Check, FileText, Ghost, HandCoins, Mail, Sparkles } from "lucide-react";
import { CandidateFigure, FounderFigure } from "./Characters";
import { cn } from "./ui";

/**
 * Landing-page story, told without captions: the job hunt as a road from you to the
 * person who hires. Roadblocks drop onto the road (fake listings, agencies, pay-to-apply
 * middlemen, wrong-fit roles, a flooded inbox); CommonGround's scan stamps each one and
 * flings it off; the clean path lights up; your note arcs across; the founder waves back.
 *
 *  0 roadblocks land, your application gets stuck   1 the scan stamps each roadblock
 *  2 roadblocks fly off, path + common ground        3 your note arcs straight across
 *  4 the founder waves and replies                   5 coffee chat booked, you cheer
 */

const PHASE_MS = [3100, 2900, 1800, 1500, 2200, 2400];
/** Height (px from the top of the wide scene) where both characters' hands meet the road. */
const ROAD = 166;

interface Block {
  icon: typeof Ghost;
  title: string;
  sub: string;
  cleared: string;
  /** Up (-1) or down (+1) from the road on wide screens. */
  side: -1 | 1;
}

const BLOCKS: Block[] = [
  { icon: Ghost, title: "Fake job post", sub: "Up for months, never hiring", cleared: "Not a real opening", side: -1 },
  { icon: Building2, title: "Agency middleman", sub: "Resells your CV", cleared: "Skipped: middleman", side: 1 },
  { icon: HandCoins, title: "Pay-to-apply", sub: "“Small fee for a referral”", cleared: "No fees, ever", side: -1 },
  { icon: Ban, title: "Wrong-fit role", sub: "Senior Java, you do React", cleared: "Ranked out", side: 1 },
  { icon: Bot, title: "Bulk & bot applicants", sub: "Founder's inbox is flooded", cleared: "Yours is specific", side: -1 },
];

function useWide() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const set = () => setWide(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);
  return wide;
}

/** Celebration sparks around you when the chat is booked. */
function Sparks() {
  const spots = [[-62, -100], [54, -114], [-74, -44], [66, -56], [0, -132], [-30, -150]];
  return (
    <>
      {spots.map(([x, y], k) => (
        <motion.span
          key={k}
          className="pointer-events-none absolute left-1/2 top-1/2 text-[18px]"
          initial={{ opacity: 0, x, y: y + 24, scale: 0.3 }}
          animate={{ opacity: [0, 1, 0], y: [y + 24, y, y - 16], scale: [0.3, 1.15, 0.8], rotate: [0, k % 2 ? 25 : -25] }}
          transition={{ duration: 1.3, delay: k * 0.1, repeat: 1, repeatDelay: 0.1 }}
        >
          {k % 3 === 0 ? "🎉" : "✨"}
        </motion.span>
      ))}
    </>
  );
}

/** Bulk applications buzzing around the founder before the filter. */
function InboxFlood() {
  const spots: [number, number][] = [[-82, 18], [-60, -18], [-96, 64], [58, -8], [-44, 44], [74, 46], [-20, -34]];
  return (
    <>
      {spots.map(([x, y], k) => (
        <motion.span
          key={k}
          className="pointer-events-none absolute left-1/2 top-[56px] flex h-6 w-7 items-center justify-center rounded-md bg-white text-faint shadow-md"
          initial={{ opacity: 0, x: x * 1.6, y: y - 30, scale: 0.4 }}
          animate={{ opacity: 1, x: [x, x + 4, x - 3, x], y: [y, y - 3, y + 2, y], scale: 1, rotate: k % 2 ? 8 : -8 }}
          exit={{ opacity: 0, scale: 0.3, x: x * 2.2, y: y - 60, transition: { duration: 0.45, delay: k * 0.03 } }}
          transition={{
            opacity: { duration: 0.4, delay: 0.2 + k * 0.12 },
            scale: { duration: 0.4, delay: 0.2 + k * 0.12 },
            x: { repeat: Infinity, duration: 0.9, delay: 0.2 + k * 0.12 },
            y: { repeat: Infinity, duration: 1.1, delay: 0.2 + k * 0.12 },
          }}
        >
          <Mail className="h-3.5 w-3.5" />
        </motion.span>
      ))}
    </>
  );
}

function YouCard({ phase }: { phase: number }) {
  const mood = phase === 0 ? "worried" : phase === 5 ? "cheer" : phase >= 2 ? "happy" : "neutral";
  return (
    <div className="relative flex flex-col items-center text-center">
      <motion.div animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 3.2, ease: "easeInOut" }} className="relative">
        <CandidateFigure mood={mood} className="h-[210px] min-[900px]:h-[290px]" />
        {phase === 5 && <Sparks />}
      </motion.div>
      <div className="mt-1 font-display text-[19px] font-bold tracking-[-0.03em] text-ink">You</div>
      <div className="text-[13px] text-muted">Fresher · React · Python</div>
    </div>
  );
}

function FounderCard({ phase, wide }: { phase: number; wide: boolean }) {
  const mood = phase === 4 ? "wave" : phase === 5 ? "happy" : "busy";
  return (
    <div className="relative flex flex-col items-center text-center">
      <motion.div animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 3.6, ease: "easeInOut", delay: 0.6 }} className="relative">
        <FounderFigure mood={mood} className="h-[210px] min-[900px]:h-[290px]" />
        <AnimatePresence>{phase <= 1 && <InboxFlood key="flood" />}</AnimatePresence>
        {/* Speech bubble beside the founder (below the label on phones) */}
        <div className="absolute z-30 max-[899px]:left-1/2 max-[899px]:top-[calc(100%+52px)] max-[899px]:-translate-x-1/2 min-[900px]:right-[calc(100%-6px)] min-[900px]:top-[58px]">
          <AnimatePresence mode="wait">
            {phase === 4 && (
              <motion.div
                key="reply"
                initial={{ opacity: 0, y: 10, scale: 0.8 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: "spring", stiffness: 360, damping: 20, delay: 0.25 }}
                className="w-[224px] origin-bottom-right rounded-2xl bg-white px-4 py-3 text-left text-[13.5px] font-medium leading-snug text-ink shadow-xl min-[900px]:rounded-br-sm"
              >
                “Nice, you've actually used our SDK. Free Tue 4pm?”
              </motion.div>
            )}
            {phase === 5 && !wide && (
              <motion.div
                key="booked"
                initial={{ opacity: 0, scale: 0.5, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 15 }}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-white px-4 py-2 text-[13.5px] font-bold text-ink shadow-xl"
              >
                <CalendarCheck className="h-4 w-4 text-mint" /> Coffee chat · Tue 4 PM
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
      <div className="mt-1 flex items-center gap-2 font-display text-[19px] font-bold tracking-[-0.03em] text-ink">
        Founder / HR
        <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2 py-0.5 font-sans text-[11px] font-bold tracking-normal text-white">
          <motion.span className="h-1.5 w-1.5 rounded-full bg-white" animate={{ opacity: [1, 0.3, 1] }} transition={{ repeat: Infinity, duration: 1.4 }} />
          Hiring
        </span>
      </div>
      <div className="text-[13px] text-muted">Real startup · Bengaluru</div>
    </div>
  );
}

/** One roadblock card: lands, shakes, gets stamped as the scan passes, then is flung off. */
function Roadblock({ b, i, phase, wide }: { b: Block; i: number; phase: number; wide: boolean }) {
  const Icon = b.icon;
  const [stamped, setStamped] = useState(false);
  useEffect(() => {
    if (phase === 0) return setStamped(false);
    if (phase >= 2) return setStamped(true);
    const t = setTimeout(() => setStamped(true), (0.35 + i * 0.38) * 1000);
    return () => clearTimeout(t);
  }, [phase, i]);

  const tilt = b.side * (i % 2 ? 2.5 : -2.5);
  return (
    <motion.div
      initial={wide ? { opacity: 0, y: -150, rotate: b.side * 14, scale: 0.9 } : { opacity: 0, y: -24, scale: 0.9 }}
      animate={wide ? { opacity: 1, y: b.side * 30, rotate: tilt, scale: 1 } : { opacity: 1, y: 0, scale: 1 }}
      exit={
        wide
          ? { opacity: 0, y: b.side * 190, x: (i - 2) * 26, rotate: b.side * 28, scale: 0.6, transition: { duration: 0.65, delay: i * 0.07, ease: [0.5, 0, 0.75, 0] } }
          : { opacity: 0, scale: 0.6, transition: { duration: 0.35, delay: i * 0.05 } }
      }
      transition={{ type: "spring", stiffness: 260, damping: 17, delay: 0.1 + i * 0.13 }}
      className="w-[152px]"
    >
      {/* the shake, while your application is stuck */}
      <motion.div
        animate={phase === 0 ? { x: [0, -4, 4, -3, 3, 0] } : { x: 0 }}
        transition={phase === 0 ? { duration: 0.55, delay: 1.7 + i * 0.08 } : { duration: 0.2 }}
        className={cn(
          "relative overflow-hidden rounded-2xl bg-white px-3 py-2.5 text-left shadow-[0_14px_30px_-14px_rgb(15_26_46/0.45)] transition-[box-shadow] duration-500",
          stamped ? "ring-1 ring-[#d6e4f7]" : "ring-2 ring-[#ffb4b4]"
        )}
      >
        <div className="flex items-center gap-2">
          <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors duration-300", stamped ? "bg-paper-2 text-faint" : "bg-[var(--rose-soft)] text-rose")}>
            <Icon className="h-4 w-4" />
          </span>
          <span className={cn("text-[12.5px] font-bold leading-tight transition-colors duration-300", stamped ? "text-faint line-through decoration-2" : "text-ink")}>{b.title}</span>
        </div>
        <div className={cn("mt-1 text-[11.5px] leading-snug transition-colors duration-300", stamped ? "text-faint" : "text-muted")}>{b.sub}</div>
        <AnimatePresence>
          {stamped && (
            <motion.span
              key="stamp"
              initial={{ opacity: 0, scale: 2, rotate: -16 }}
              animate={{ opacity: 1, scale: 1, rotate: -6 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", stiffness: 520, damping: 17 }}
              className="absolute inset-0 flex items-center justify-center bg-white/55"
            >
              <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-white shadow-[0_6px_16px_-6px_#2f7cf0]">
                <Check className="h-3 w-3" /> {b.cleared}
              </span>
            </motion.span>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

/** A bright pulse that keeps flowing along the cleared path. */
function FlowPulse({ vertical = false }: { vertical?: boolean }) {
  return (
    <motion.span
      className={cn(
        "pointer-events-none absolute z-10 rounded-full bg-white shadow-[0_0_16px_6px_rgb(47_124_240/0.55)]",
        vertical ? "left-1/2 -ml-[2.5px] h-10 w-[5px]" : "h-[5px] w-14"
      )}
      style={vertical ? undefined : { top: ROAD - 2.5 }}
      initial={vertical ? { top: "0%", opacity: 0 } : { left: "0%", opacity: 0 }}
      animate={vertical ? { top: ["0%", "90%"], opacity: [0, 1, 1, 0] } : { left: ["0%", "94%"], opacity: [0, 1, 1, 0] }}
      transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}

/** Your note: an envelope arcing across with a short trail. */
function FlyingNote() {
  return (
    <>
      {[0.16, 0.1, 0.05, 0].map((lag, k) => (
        <motion.span
          key={k}
          className={cn(
            "absolute z-30 flex items-center justify-center rounded-full",
            k === 3 ? "h-12 w-12 bg-accent text-white shadow-[0_0_28px_rgb(47_124_240/0.65)]" : "h-3 w-3 bg-accent/40"
          )}
          style={{ marginLeft: k === 3 ? -24 : -6, marginTop: k === 3 ? -24 : -6 }}
          initial={{ left: "0%", top: ROAD, opacity: 0 }}
          animate={{ left: ["0%", "100%"], top: [ROAD, ROAD - 54, ROAD], opacity: k === 3 ? [0, 1, 1] : [0, 0.6 - k * 0.12, 0] }}
          exit={{ opacity: 0, scale: 0.3, transition: { duration: 0.25 } }}
          transition={{ duration: 1.15, ease: [0.6, 0, 0.35, 1], delay: lag, top: { duration: 1.15, ease: "easeInOut", delay: lag } }}
        >
          {k === 3 && <Mail className="h-5 w-5" />}
        </motion.span>
      ))}
    </>
  );
}

export function ColdEmailStory() {
  const reduce = useReducedMotion();
  const wide = useWide();
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (reduce) {
      setPhase(5);
      return;
    }
    const t = setTimeout(() => setPhase((p) => (p + 1) % PHASE_MS.length), PHASE_MS[phase]);
    return () => clearTimeout(t);
  }, [phase, reduce]);

  const still = Boolean(reduce);
  const roadblocksOn = !still && phase <= 1;
  const pathOn = still || phase >= 2;

  return (
    <div
      className="relative mx-auto w-full max-w-[1060px]"
      role="img"
      aria-label="How CommonGround works: fake job posts, agencies, pay-to-apply middlemen, wrong-fit roles and bulk applications stand between you and a founder. CommonGround filters them out, finds what you share, and your short note goes straight to the founder, who replies and books a chat."
    >
      {/* Ambient: soft drifting light and a floor the scene stands on (no card box) */}
      <motion.span
        className="pointer-events-none absolute left-[18%] top-[10%] h-48 w-48 rounded-full bg-white/40 blur-3xl"
        animate={{ x: [0, 40, 0], y: [0, 20, 0] }}
        transition={{ repeat: Infinity, duration: 12, ease: "easeInOut" }}
        aria-hidden="true"
      />
      <motion.span
        className="pointer-events-none absolute right-[16%] top-[30%] h-40 w-40 rounded-full bg-[#ffd9c2]/40 blur-3xl"
        animate={{ x: [0, -30, 0], y: [0, -16, 0] }}
        transition={{ repeat: Infinity, duration: 10, ease: "easeInOut" }}
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute inset-x-[4%] bottom-0 h-[55%] rounded-[50%] bg-[radial-gradient(closest-side,rgb(255_255_255/0.75),transparent)] blur-2xl" aria-hidden="true" />

      {wide ? (
        <div className="relative h-[400px]">
          <div className="absolute left-0 top-[30px] z-20 w-[200px]">
            <YouCard phase={phase} />
          </div>
          <div className="absolute right-0 top-[30px] z-20 w-[200px]">
            <FounderCard phase={phase} wide={wide} />
          </div>

          {/* The road */}
          <div className="absolute inset-y-0 left-[162px] right-[162px]">
            <span
              className="absolute left-0 right-0 h-[3px] rounded-full"
              style={{ top: ROAD - 1.5, background: "repeating-linear-gradient(90deg, rgb(110 130 165 / 0.45) 0 8px, transparent 8px 15px)" }}
            />
            <motion.span
              className="absolute left-0 right-0 h-[5px] origin-left rounded-full bg-[linear-gradient(90deg,#5b9cf6,#2f7cf0,#ff9a62)] shadow-[0_0_20px_rgb(47_124_240/0.5)]"
              style={{ top: ROAD - 2.5 }}
              initial={false}
              animate={{ scaleX: pathOn ? 1 : 0 }}
              transition={{ duration: still ? 0 : 0.8, ease: [0.16, 1, 0.3, 1], delay: phase === 2 ? 0.35 : 0 }}
            />
            {pathOn && !still && phase !== 3 && <FlowPulse />}

            {/* Scan beam */}
            <AnimatePresence>
              {phase === 1 && !still && (
                <motion.span
                  key="beam"
                  className="pointer-events-none absolute bottom-10 top-24 z-30 w-[80px] rounded-full bg-[linear-gradient(90deg,transparent,rgb(47_124_240/0.25),transparent)]"
                  initial={{ left: "-8%" }}
                  animate={{ left: "100%" }}
                  exit={{ opacity: 0, transition: { duration: 0.25 } }}
                  transition={{ duration: 2.2, ease: "easeInOut" }}
                >
                  <span className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-accent shadow-[0_0_14px_#2f7cf0]" />
                  <span className="absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-white shadow-md">
                    <Sparkles className="h-3 w-3" /> CommonGround
                  </span>
                </motion.span>
              )}
            </AnimatePresence>

            {/* Roadblocks */}
            <AnimatePresence>
              {roadblocksOn &&
                BLOCKS.map((b, i) => (
                  <div key={b.title} className="absolute z-20 -translate-x-1/2 -translate-y-1/2" style={{ left: `${10 + i * 20}%`, top: ROAD }}>
                    <Roadblock b={b} i={i} phase={phase} wide />
                  </div>
                ))}
            </AnimatePresence>

            {/* What you share, once the path is clear */}
            <AnimatePresence>
              {!still && (phase === 2 || phase === 3) && (
                <motion.span
                  key="shared"
                  initial={{ opacity: 0, y: 10, scale: 0.85 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.9 }}
                  transition={{ delay: still ? 0 : 0.6, type: "spring", stiffness: 380, damping: 20 }}
                  className="absolute left-0 right-0 z-20 mx-auto inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 py-2 text-[13.5px] font-bold text-accent shadow-lg"
                  style={{ top: ROAD - 56 }}
                >
                  <Sparkles className="h-4 w-4" /> You both: React · AI agents · hiring frontend
                </motion.span>
              )}
            </AnimatePresence>

            {/* Your application gets stuck (phase 0) / your note arcs across (phase 3) */}
            <AnimatePresence>
              {phase === 0 && !still && (
                <motion.span
                  key="stuck"
                  className="absolute z-30 -ml-5 flex flex-col items-center"
                  style={{ top: ROAD - 20 }}
                  initial={{ left: "0%", opacity: 0 }}
                  animate={{ left: ["0%", "0%", "31%", "26%", "28%"], opacity: [0, 1, 1, 1, 1] }}
                  exit={{ opacity: 0, scale: 0.5, transition: { duration: 0.3 } }}
                  transition={{ duration: 2, times: [0, 0.3, 0.7, 0.85, 1], ease: "easeOut" }}
                >
                  <motion.span
                    animate={{ rotate: [0, 0, 0, -18, 10, 0] }}
                    transition={{ duration: 2, times: [0, 0.6, 0.7, 0.78, 0.88, 1] }}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-faint shadow-lg"
                  >
                    <FileText className="h-[18px] w-[18px]" />
                  </motion.span>
                  <motion.span
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1.9 }}
                    className="mt-1.5 whitespace-nowrap rounded-full bg-rose px-2.5 py-1 text-[11.5px] font-bold text-white shadow-md"
                  >
                    Lost in the noise
                  </motion.span>
                </motion.span>
              )}
              {phase === 3 && !still && <FlyingNote key="note" />}
            </AnimatePresence>

            {/* Finale: the two of you actually meet */}
            <AnimatePresence>
              {(still || phase === 5) && (
                <motion.div
                  key="meet"
                  className="absolute inset-x-0 z-20 mx-auto flex w-[270px] flex-col items-center"
                  style={{ top: ROAD - 18 }}
                  initial={{ opacity: 0, y: 24, scale: 0.85 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.95, transition: { duration: 0.3 } }}
                  transition={{ type: "spring", stiffness: 260, damping: 20 }}
                >
                  <motion.span
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: still ? 0 : 0.35, type: "spring", stiffness: 420, damping: 15 }}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-white px-4 py-2 text-[14px] font-bold text-ink shadow-xl"
                  >
                    <CalendarCheck className="h-4 w-4 text-mint" /> Coffee chat booked · Tue 4 PM
                  </motion.span>
                  <img src="/illustrations/undraw/meeting.svg" alt="" className="mt-3 h-[165px] w-auto drop-shadow-[0_14px_22px_rgb(15_26_46/0.18)]" draggable={false} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      ) : (
        /* Phones: the road runs top to bottom */
        <div className="relative flex flex-col items-center gap-3 pt-2">
          <YouCard phase={phase} />
          <div className="relative flex min-h-[110px] w-full items-center justify-center py-2">
            <span
              className="absolute bottom-0 left-1/2 top-0 w-[3px] -translate-x-1/2"
              style={{ background: "repeating-linear-gradient(180deg, rgb(110 130 165 / 0.45) 0 8px, transparent 8px 15px)" }}
            />
            <motion.span
              className="absolute bottom-0 left-1/2 top-0 -ml-[2.5px] w-[5px] origin-top rounded-full bg-[linear-gradient(180deg,#5b9cf6,#2f7cf0,#ff9a62)]"
              initial={false}
              animate={{ scaleY: pathOn ? 1 : 0 }}
              transition={{ duration: still ? 0 : 0.7 }}
            />
            {pathOn && !still && phase !== 3 && <FlowPulse vertical />}
            <div className="relative grid w-full grid-cols-2 gap-2.5">
              <AnimatePresence>
                {roadblocksOn &&
                  BLOCKS.map((b, i) => (
                    <div key={b.title} className={cn("flex", i % 2 ? "justify-start" : "justify-end", i === 4 && "col-span-2 justify-center")}>
                      <Roadblock b={b} i={i} phase={phase} wide={false} />
                    </div>
                  ))}
              </AnimatePresence>
            </div>
            <AnimatePresence>
              {(still || phase === 2) && (
                <motion.span
                  key="shared-m"
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-x-0 top-1/2 z-20 mx-auto -mt-4 inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3.5 py-1.5 text-[12.5px] font-bold text-accent shadow-lg"
                >
                  <Sparkles className="h-3.5 w-3.5" /> You both: React · AI agents
                </motion.span>
              )}
              {(still || phase === 5) && (
                <motion.img
                  key="meet-m"
                  src="/illustrations/undraw/meeting.svg"
                  alt=""
                  draggable={false}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.25 } }}
                  transition={{ type: "spring", stiffness: 260, damping: 20 }}
                  className="relative z-20 h-[120px] w-auto drop-shadow-[0_10px_18px_rgb(15_26_46/0.18)]"
                />
              )}
              {phase === 3 && !still && (
                <motion.span
                  key="fly-m"
                  className="absolute left-1/2 z-30 -ml-5 flex h-10 w-10 items-center justify-center rounded-full bg-accent text-white shadow-[0_0_22px_rgb(47_124_240/0.6)]"
                  initial={{ top: "0%" }}
                  animate={{ top: "70%" }}
                  exit={{ opacity: 0, scale: 0.4, transition: { duration: 0.25 } }}
                  transition={{ duration: 1.1, ease: [0.65, 0, 0.35, 1] }}
                >
                  <Mail className="h-4 w-4" />
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <div className="pb-16">
            <FounderCard phase={phase} wide={wide} />
          </div>
        </div>
      )}
    </div>
  );
}
