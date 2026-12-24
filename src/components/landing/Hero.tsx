"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { EASE } from "./motion";
import { useReduceMotion } from "./useReduceMotion";

// Full-screen hero. The background is public/hero.mp4 (silent, looping) when
// it exists; otherwise, or when the visitor prefers reduced motion, a dark gradient.
export function Hero({ video, poster }: { video: string | null; poster: string | null }) {
  const reduce = useReduceMotion();
  const enter = (delay: number) => ({
    initial: { opacity: 0, y: 20 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, ease: EASE, delay },
  });

  return (
    <section className="relative flex min-h-[100svh] items-end overflow-hidden bg-ink text-paper">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_20%,#2a2620_0%,#0e0e0d_60%)]" />
      {video && !reduce && (
        <video
          className="absolute inset-0 h-full w-full object-cover opacity-60"
          src={video}
          poster={poster ?? undefined}
          autoPlay
          muted
          loop
          playsInline
          aria-hidden
        />
      )}
      {video && reduce && poster && (
        // eslint-disable-next-line @next/next/no-img-element -- optional local still
        <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
      )}
      {/* Keeps the headline readable over any video. */}
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-ink/30" />

      <div className="relative mx-auto w-full max-w-6xl px-5 pb-20 pt-40 sm:px-8 sm:pb-28">
        <motion.p {...enter(0)} className="mb-6 text-xs font-medium uppercase tracking-[0.25em] text-gold">
          Critique from working musicians
        </motion.p>
        <motion.h1
          {...enter(0.1)}
          className="max-w-4xl font-display text-5xl font-light leading-[1.05] tracking-tight sm:text-7xl"
        >
          Find your teacher by watching them play.
        </motion.h1>
        <motion.p {...enter(0.2)} className="mt-6 max-w-xl text-lg text-paper/70">
          Hear them perform. Send one recording. Keep the teacher who fits.
        </motion.p>
        <motion.div {...enter(0.3)} className="mt-10">
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 rounded-full bg-paper px-7 py-3.5 text-sm font-medium text-ink transition-colors hover:bg-gold hover:text-ink"
          >
            Sign up free
            <span aria-hidden>→</span>
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
