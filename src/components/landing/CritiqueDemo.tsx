"use client";

import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "motion/react";
import { useRef, useState } from "react";
import { EASE } from "./motion";
import { useReduceMotion } from "./useReduceMotion";

// Demo data only (no database): what a teacher's comments look like.
const LENGTH = 60; // seconds
const COMMENTS = [
  { at: 12, tag: "Bow speed", text: "Keep it even through the long note." },
  { at: 31, tag: "Phrasing", text: "Lean into the high note." },
  { at: 48, tag: "Intonation", text: "The F sharp is a little low." },
];

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// The main moment: as you scroll through this section the playhead moves along
// a mock recording, and each teacher comment appears at its moment.
export function CritiqueDemo({ still }: { still: string | null }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReduceMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const playhead = useTransform(scrollYProgress, [0.08, 0.92], [0, 1], { clamp: true });
  const width = useTransform(playhead, (p) => `${p * 100}%`);
  const [seconds, setSeconds] = useState(0);
  useMotionValueEvent(playhead, "change", (p) => setSeconds(p * LENGTH));

  const now = reduce ? LENGTH : seconds;
  const shown = COMMENTS.filter((c) => now >= c.at);

  return (
    <section ref={ref} className={`relative bg-ink text-paper ${reduce ? "" : "h-[280vh]"}`}>
      <div className={`${reduce ? "" : "sticky top-0 min-h-[100svh]"} flex items-center`}>
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-24 sm:px-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.25em] text-gold">A critique, moment by moment</p>
            <h2 className="mt-4 font-display text-3xl font-light tracking-tight sm:text-5xl">
              Feedback where it happens.
            </h2>

            {/* Mock player (demo data) */}
            <div className="mt-10 overflow-hidden rounded-2xl border border-paper/10 bg-[#171614]">
              <div className="relative aspect-video">
                {still ? (
                  // eslint-disable-next-line @next/next/no-img-element -- optional local still
                  <img src={still} alt="A student playing" className="absolute inset-0 h-full w-full object-cover opacity-70" />
                ) : (
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_40%_40%,#3a3328_0%,#171614_65%)]" />
                )}
                <div className="absolute left-4 top-4 rounded-full bg-ink/60 px-3 py-1 text-xs text-paper/80 backdrop-blur">
                  Student S-4F2A · Violin · Bach, Partita No. 2
                </div>
              </div>
              <div className="space-y-3 px-4 pb-4 pt-3">
                <div className="relative h-1.5 rounded-full bg-paper/15">
                  <motion.div
                    className="absolute inset-y-0 left-0 rounded-full bg-paper/70"
                    style={{ width: reduce ? "100%" : width }}
                  />
                  {COMMENTS.map((c) => (
                    <AnimatePresence key={c.at}>
                      {now >= c.at && (
                        <motion.span
                          initial={{ scale: 0, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0, opacity: 0 }}
                          transition={{ duration: 0.5, ease: EASE }}
                          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#171614] bg-gold"
                          style={{ left: `${(c.at / LENGTH) * 100}%` }}
                          aria-hidden
                        />
                      )}
                    </AnimatePresence>
                  ))}
                </div>
                <div className="flex justify-between font-mono text-xs text-paper/50">
                  <span>{clock(now)}</span>
                  <span>{clock(LENGTH)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Teacher comments (demo data) */}
          <ul className="space-y-3 lg:pt-28" aria-label="Teacher comments">
            <AnimatePresence initial={false}>
              {shown.map((c) => (
                <motion.li
                  key={c.at}
                  layout
                  initial={{ opacity: 0, y: 16, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.6, ease: EASE }}
                  className="rounded-xl border border-paper/10 bg-paper/[0.04] p-5"
                >
                  <p className="font-mono text-xs text-gold">
                    {clock(c.at)} · {c.tag}
                  </p>
                  <p className="mt-2 text-paper/90">{c.text}</p>
                </motion.li>
              ))}
            </AnimatePresence>
            {shown.length === 0 && <li className="text-sm text-paper/40">Scroll to play the recording.</li>}
          </ul>
        </div>
      </div>
    </section>
  );
}

