"use client";

import { useT } from "@/lib/i18n/client";
import Link from "next/link";
import { motion, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, useState } from "react";
import { DriftingStaff } from "./DriftingStaff";
import { FloatingCard } from "./FloatingCard";
import { CommentCard, HERO_EXAMPLES, TeacherCard } from "./HeroCards";
import { InteractiveViolin } from "./InteractiveViolin";
import { EASE } from "./motion";
import { useReduceMotion } from "./useReduceMotion";

// Hero: wine-to-black gradient, faint staff lines that drift and follow the
// mouse a little, a large violin drawing and two example cards that rotate
// through instruments (a button pauses them; hovering doesn't).
// public/hero.mp4, if present, plays faintly underneath.
const ROTATE_MS = 4500;
export function Hero({ video, poster }: { video: string | null; poster: string | null }) {
  const t = useT();
  const reduce = useReduceMotion();
  // Mouse position over the hero, from -0.5 to 0.5, smoothed.
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const mouseX = useSpring(rawX, { stiffness: 60, damping: 20 });
  const mouseY = useSpring(rawY, { stiffness: 60, damping: 20 });
  function track(e: React.PointerEvent<HTMLElement>) {
    if (e.pointerType !== "mouse" || reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    rawX.set((e.clientX - r.left) / r.width - 0.5);
    rawY.set((e.clientY - r.top) / r.height - 0.5);
  }
  // Rotating examples. Off when the device asks to reduce motion.
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const rotating = !paused && !reduce;
  useEffect(() => {
    if (!rotating) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % HERO_EXAMPLES.length), ROTATE_MS);
    return () => clearInterval(timer);
  }, [rotating]);
  const example = HERO_EXAMPLES[index];

  const enter = (delay: number) => ({
    initial: { opacity: 0, y: 20 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, ease: EASE, delay },
  });

  return (
    <section className="relative overflow-hidden bg-ink text-paper" onPointerMove={track} onPointerLeave={() => { rawX.set(0); rawY.set(0); }}>
      {video && !reduce && (
        <video className="absolute inset-0 h-full w-full object-cover opacity-30" src={video} poster={poster ?? undefined} autoPlay muted loop playsInline aria-hidden />
      )}
      <div className="absolute inset-0 bg-[linear-gradient(160deg,rgba(107,31,43,0.92)_0%,rgba(58,20,26,0.9)_45%,rgba(14,14,13,0.97)_100%)]" />
      {/* Faint staff lines across the background */}
      <div className="pointer-events-none absolute inset-x-0 top-[22%] space-y-24 text-cream/[0.07]">
        {[0, 1, 2].map((i) => (
          <StaffLayer key={i} mouseX={mouseX} mouseY={mouseY} depth={0.6 + i * 0.5} reduce={reduce}>
            <DriftingStaff length={2400} duration={70 + i * 15} reverse={i === 1} className="h-24 w-[2400px] max-w-none" />
          </StaffLayer>
        ))}
      </div>

      <div className="relative mx-auto grid min-h-[100svh] max-w-6xl items-center gap-12 px-5 pb-20 pt-32 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:pb-24">
        <div>
          <motion.p {...enter(0)} className="mb-6 text-xs font-medium uppercase tracking-[0.25em] text-rosin">
            {t("Critique from working musicians")}
          </motion.p>
          <motion.h1 {...enter(0.1)} className="max-w-3xl font-display text-5xl font-light leading-[1.05] tracking-tight sm:text-7xl">
            {t("Find your teacher by watching them play.")}
          </motion.h1>
          <motion.p {...enter(0.2)} className="mt-6 max-w-xl text-lg text-cream/75">
            {t("Hear them perform. Send one recording. Keep the teacher who fits.")}
          </motion.p>
          <motion.div {...enter(0.3)} className="mt-10">
            <Link
              href="/signup"
              className="btn-press inline-flex items-center gap-2 rounded-full bg-cream px-7 py-3.5 text-sm font-medium text-ink hover:bg-rosin"
            >
              {t("Get started")}
              <span aria-hidden>→</span>
            </Link>
          </motion.div>
        </div>

        {/* Violin with the two example cards around it */}
        <motion.div {...enter(0.25)} className="relative mx-auto h-[420px] w-full max-w-md sm:h-[520px]">
          <InteractiveViolin className="absolute left-1/2 top-0 h-full -translate-x-1/2 rotate-[14deg] text-rosin/70" strokeWidth={1.6} />
          <div className="absolute left-0 top-[12%] sm:-left-6">
            <FloatingCard mouseX={mouseX} mouseY={mouseY} depth={1}>
              <TeacherCard example={example} />
            </FloatingCard>
          </div>
          <div className="absolute bottom-[8%] right-0 sm:-right-4">
            <FloatingCard mouseX={mouseX} mouseY={mouseY} depth={1.6} delay={1.2}>
              <CommentCard example={example} />
            </FloatingCard>
          </div>
          {!reduce && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-pressed={paused}
              className="absolute -bottom-10 left-1/2 -translate-x-1/2 rounded-full border border-cream/25 px-3 py-1 text-xs text-cream/70 hover:border-cream/60 hover:text-cream"
            >
              {paused ? t("Play examples") : t("Pause examples")}
            </button>
          )}
        </motion.div>
      </div>
    </section>
  );
}

// One background staff, nudged a few pixels toward the mouse; deeper layers
// move a little more, so the notes seem to float.
function StaffLayer({ children, mouseX, mouseY, depth, reduce }: { children: React.ReactNode; mouseX: MotionValue<number>; mouseY: MotionValue<number>; depth: number; reduce: boolean }) {
  const x = useTransform(mouseX, (v) => v * 28 * depth);
  const y = useTransform(mouseY, (v) => v * 16 * depth);
  return <motion.div style={reduce ? undefined : { x, y }}>{children}</motion.div>;
}
