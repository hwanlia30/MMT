"use client";

import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "motion/react";
import { useRef, useState } from "react";
import { Staff, Violin } from "./Art";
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
    <section ref={ref} className={`relative bg-[linear-gradient(170deg,#3a1a14_0%,#5a2a1c_40%,#6b1f2b_75%,#2a1215_100%)] text-paper ${reduce ? "" : "h-[280vh]"}`}>
      <div className={`${reduce ? "" : "sticky top-0 min-h-[100svh]"} flex items-center`}>
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-24 sm:px-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.25em] text-rosin">A critique, moment by moment</p>
            <h2 className="mt-4 font-display text-3xl font-light tracking-tight sm:text-5xl">
              Feedback where it happens.
            </h2>

            {/* Mock player (demo data) */}
            <div className="mt-10 overflow-hidden rounded-2xl border border-cream/15 bg-[#24130f] shadow-2xl shadow-black/30">
              <div className="relative aspect-video">
                {still ? (
                  // eslint-disable-next-line @next/next/no-img-element -- optional local still
                  <img src={still} alt="A student playing" className="absolute inset-0 h-full w-full object-cover opacity-70" />
                ) : (
                  <PracticeRoom />
                )}
                <div className="absolute left-4 top-4 rounded-full bg-ink/60 px-3 py-1 text-xs text-paper/80 backdrop-blur">
                  Student S-4F2A · Violin · Bach, Partita No. 2
                </div>
              </div>
              <div className="space-y-3 px-4 pb-4 pt-3">
                <div className="relative h-1.5 rounded-full bg-paper/15">
                  <motion.div
                    className="absolute inset-y-0 left-0 rounded-full bg-cream/80"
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
                          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#24130f] bg-rosin"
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
                  className="rounded-xl bg-cream p-5 text-ink shadow-lg shadow-black/20"
                >
                  <p className="font-mono text-xs text-wine">
                    {clock(c.at)} · {c.tag}
                  </p>
                  <p className="mt-2 font-medium">{c.text}</p>
                </motion.li>
              ))}
            </AnimatePresence>
            {shown.length === 0 && <li className="text-sm text-cream/50">Scroll to play the recording.</li>}
          </ul>
        </div>
      </div>
    </section>
  );
}


// Placeholder until public/critique-demo.jpg exists: a warm practice room with
// window light, a staff on the wall and a violin.
function PracticeRoom() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_75%_15%,#c4844e_0%,#8a5232_30%,#3a1a14_80%)]">
      <div className="absolute right-[12%] top-0 h-[55%] w-[22%] bg-gradient-to-b from-cream/35 to-transparent blur-sm" />
      <div className="absolute inset-x-0 bottom-0 h-[28%] bg-[#2a1610]/70" />
      <Staff className="absolute left-[6%] top-[14%] w-[42%] text-cream/25" />
      <Violin className="absolute bottom-[6%] left-1/2 h-[82%] -translate-x-1/2 -rotate-[24deg] text-cream/70" strokeWidth={2.2} />
    </div>
  );
}
