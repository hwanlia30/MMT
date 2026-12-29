"use client";

import { useT } from "@/lib/i18n/client";
import { useLenis } from "lenis/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
// a mock recording and each teacher comment appears at its moment. Markers
// (and comment cards) are clickable: the playhead jumps there and that
// comment is highlighted.
export function CritiqueDemo({ still }: { still: string | null }) {
  const t = useT();
  const ref = useRef<HTMLElement>(null);
  const spacer = useRef<HTMLDivElement>(null);
  const releaseY = useRef<number | null>(null);
  const lenis = useLenis();
  const reduce = useReduceMotion();
  const [finished, setFinished] = useState(false);
  const pinned = !reduce && !finished;
  const [scrolled, setScrolled] = useState(0);
  const [revealed, setRevealed] = useState(0);
  const [jump, setJump] = useState<{ at: number; from: number } | null>(null);

  useEffect(() => {
    const section = ref.current;
    const space = spacer.current;
    if (!pinned || !section || !space) return;

    const update = () => {
      // Only the extra scroll distance drives playback. The comments can
      // grow taller than the viewport when stacked below the player.
      const distance = space.offsetHeight;
      const passed = -section.getBoundingClientRect().top;
      if (!distance || releaseY.current !== null) return;
      const seconds = Math.max(0, Math.min(1, passed / distance)) * LENGTH;
      setScrolled(seconds);
      setRevealed((r) => Math.max(r, seconds));
      setJump((j) => (j && Math.abs(seconds - j.from) > 1.5 ? null : j));
      if (passed >= distance - 0.5) {
        releaseY.current = window.scrollY - distance;
        setFinished(true);
      }
    };

    update();
    window.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [pinned]);

  useLayoutEffect(() => {
    const y = releaseY.current;
    if (!finished || y === null) return;
    releaseY.current = null;
    // Remove the spent scroll distance before painting. Carry any ongoing
    // wheel motion forward using the new, shorter page coordinates.
    const remaining = lenis?.isScrolling === "smooth" ? lenis.targetScroll - lenis.animatedScroll : 0;
    window.scrollTo({ top: y, behavior: "instant" });
    lenis?.reset();
    lenis?.resize();
    if (remaining) lenis?.scrollTo(y + remaining, { programmatic: false });
  }, [finished, lenis]);

  const scrollTime = pinned ? scrolled : LENGTH;
  const now = jump ? jump.at : scrollTime;
  const shown = COMMENTS.filter((c) => !pinned || revealed >= c.at);
  const selected = jump?.at ?? null;
  const select = (at: number) => setJump((j) => (j?.at === at ? null : { at, from: scrollTime }));

  return (
    <section
      ref={ref}
      className="relative bg-[linear-gradient(170deg,#3a1a14_0%,#5a2a1c_40%,#6b1f2b_75%,#2a1215_100%)] text-paper"
    >
      <div className={`${pinned ? "sticky top-0" : ""} flex min-h-[100svh] items-center`}>
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-24 sm:px-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.25em] text-rosin">{t("A critique, moment by moment")}</p>
            <h2 className="mt-4 font-display text-3xl font-light tracking-tight sm:text-5xl">{t("Feedback where it happens.")}</h2>

            {/* Mock player (demo data) */}
            <div className="mt-10 overflow-hidden rounded-2xl border border-cream/15 bg-[#24130f] shadow-2xl shadow-black/30">
              <div className="relative aspect-video">
                {still ? (
                  // eslint-disable-next-line @next/next/no-img-element -- optional local still
                  <img src={still} alt={t("A student playing")} className="absolute inset-0 h-full w-full object-cover opacity-80" />
                ) : (
                  <PracticeRoom />
                )}
                <div className="absolute left-4 top-4 rounded-full bg-ink/60 px-3 py-1 text-xs text-paper/80 backdrop-blur">
                  {t("Student S-4F2A · Violin · Bach, Partita No. 2")}
                </div>
              </div>
              <div className="space-y-3 px-4 pb-4 pt-4">
                <div className="relative h-1.5 rounded-full bg-paper/15">
                  <motion.div
                    className="absolute inset-y-0 left-0 rounded-full bg-cream/80"
                    animate={{ width: `${(now / LENGTH) * 100}%` }}
                    transition={jump ? { duration: 0.5, ease: EASE } : { duration: 0 }}
                  />
                  {COMMENTS.map((c) => (
                    <AnimatePresence key={c.at}>
                      {shown.includes(c) && (
                        <motion.button
                          type="button"
                          onClick={() => select(c.at)}
                          aria-label={t("Jump to {time}, {tag}", { time: clock(c.at), tag: t(c.tag) })}
                          aria-pressed={selected === c.at}
                          initial={{ scale: 0, opacity: 0 }}
                          animate={{ scale: selected === c.at ? 1.35 : 1, opacity: 1 }}
                          exit={{ scale: 0, opacity: 0 }}
                          whileHover={{ scale: 1.3 }}
                          whileTap={{ scale: 0.9 }}
                          transition={{ duration: 0.4, ease: EASE }}
                          className="absolute top-1/2 -ml-3 -mt-3 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full"
                          style={{ left: `${(c.at / LENGTH) * 100}%` }}
                        >
                          <span
                            className={`block h-3.5 w-3.5 rounded-full border-2 border-[#24130f] transition-colors duration-300 ${
                              selected === c.at ? "bg-cream" : "bg-rosin"
                            }`}
                          />
                        </motion.button>
                      )}
                    </AnimatePresence>
                  ))}
                </div>
                <div className="flex justify-between font-mono text-xs text-paper/50">
                  <span>{clock(now)}</span>
                  <span>{shown.length > 0 ? t("Click a marker to jump") : ""}</span>
                  <span>{clock(LENGTH)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Teacher comments (demo data) */}
          <ul className="space-y-3 lg:pt-28" aria-label={t("Teacher comments")}>
            <AnimatePresence initial={false}>
              {shown.map((c) => (
                <motion.li
                  key={c.at}
                  layout
                  initial={{ opacity: 0, y: 16, scale: 0.97 }}
                  animate={{ opacity: selected === null || selected === c.at ? 1 : 0.6, y: 0, scale: selected === c.at ? 1.03 : 1 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.5, ease: EASE }}
                >
                  <button
                    type="button"
                    onClick={() => select(c.at)}
                    aria-pressed={selected === c.at}
                    className={`btn-press block w-full rounded-xl bg-cream p-5 text-left text-ink shadow-lg shadow-black/20 ${
                      selected === c.at ? "ring-2 ring-rosin ring-offset-2 ring-offset-[#5a2a1c]" : "hover:bg-[#f5ecdc]"
                    }`}
                  >
                    <span className="block font-mono text-xs text-wine">
                      {clock(c.at)} · {t(c.tag)}
                    </span>
                    <span className="mt-2 block font-medium">{t(c.text)}</span>
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
            {shown.length === 0 && <li className="text-sm text-cream/50">{t("Scroll to play the recording.")}</li>}
          </ul>
        </div>
      </div>
      {pinned && <div ref={spacer} aria-hidden className="h-[150svh]" />}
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
