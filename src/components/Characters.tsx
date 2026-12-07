"use client";

import { CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "./ui";

/**
 * The two people in the landing story: unDraw illustrations (see
 * public/illustrations/undraw/CREDITS.md), recoloured to the brand blue. The figures are
 * faceless by design, so feelings show as a small reaction bubble pinned beside the head
 * plus body motion (a worried wobble, a jump, a lean-in).
 *
 * Both artworks are cropped to the person, so percentages inside the figure box line up
 * with the drawing: the head sits in the top ~18%, the hands near 47% of the height.
 */

type CandidateMood = "worried" | "neutral" | "happy" | "cheer";
type FounderMood = "busy" | "happy" | "wave";

const SRC = "/illustrations/undraw";

function Reaction({ emoji, style, tail }: { emoji: string | null; style: CSSProperties; tail: "left" | "right" }) {
  return (
    <div className="pointer-events-none absolute z-10" style={style}>
      <AnimatePresence mode="wait">
        {emoji && (
          <motion.span
            key={emoji}
            initial={{ opacity: 0, scale: 0.3, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.5, y: -6 }}
            transition={{ type: "spring", stiffness: 520, damping: 18 }}
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-full bg-white text-[20px] shadow-[0_10px_22px_-10px_rgb(15_26_46/0.5)]",
              tail === "left" ? "rounded-bl-md" : "rounded-br-md"
            )}
          >
            {emoji}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}

function Floor() {
  return <span className="absolute inset-x-[2%] -bottom-1 h-[5%] rounded-[50%] bg-[rgb(15_26_46/0.16)] blur-[5px]" aria-hidden="true" />;
}

/** The job seeker, holding their resume. Head centre ≈ 53% across. */
export function CandidateFigure({ mood, className }: { mood: CandidateMood; className?: string }) {
  const emoji = mood === "worried" ? "😟" : mood === "cheer" ? "🥳" : mood === "happy" ? "🙂" : null;
  return (
    <div className={cn("relative aspect-[262/559.6]", className)}>
      <Floor />
      <motion.img
        src={`${SRC}/you.svg`}
        alt="You, holding your resume"
        draggable={false}
        className="relative h-full w-full select-none"
        style={{ originY: 1 }}
        animate={
          mood === "cheer"
            ? { y: [0, -18, 0, -8, 0] }
            : mood === "worried"
              ? { rotate: [0, -2, 2, -1, 0] }
              : { y: 0, rotate: 0 }
        }
        transition={{ duration: mood === "cheer" ? 1 : 0.7, delay: mood === "worried" ? 1.6 : 0 }}
      />
      {/* to the right of the head, tail pointing at it */}
      <Reaction emoji={emoji} tail="left" style={{ left: "76%", top: "-3%" }} />
    </div>
  );
}

/** The founder, mirrored so he faces you; his outstretched hand is where the road ends. Head centre ≈ 62% across. */
export function FounderFigure({ mood, className }: { mood: FounderMood; className?: string }) {
  const emoji = mood === "busy" ? "😩" : mood === "wave" ? "👋" : "😊";
  return (
    <div className={cn("relative aspect-[258/587.7]", className)}>
      <Floor />
      <motion.img
        src={`${SRC}/founder.svg`}
        alt="A startup founder"
        draggable={false}
        className="relative h-full w-full select-none"
        style={{ originY: 1, scaleX: -1 }}
        animate={mood === "wave" ? { rotate: [0, -2, 2, -1, 0], y: [0, -6, 0] } : { rotate: 0, y: 0 }}
        transition={{ duration: 0.8 }}
      />
      {/* to the left of the head (the side facing you), tail pointing at it */}
      <Reaction emoji={emoji} tail="right" style={{ right: "62%", top: "-3%" }} />
    </div>
  );
}
