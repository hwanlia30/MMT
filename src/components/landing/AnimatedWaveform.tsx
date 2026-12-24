"use client";

import { motion } from "motion/react";
import { WAVE } from "./Art";
import { useReduceMotion } from "./useReduceMotion";

// Waveform whose bars bounce like audio while `playing`.
export function AnimatedWaveform({ playing, className, bars = WAVE }: { playing: boolean; className?: string; bars?: number[] }) {
  const reduce = useReduceMotion();
  const live = playing && !reduce;
  return (
    <svg viewBox={`0 0 ${bars.length * 6} 24`} preserveAspectRatio="none" fill="currentColor" className={className} aria-hidden>
      {bars.map((h, i) => (
        <motion.rect
          key={i}
          x={i * 6 + 1}
          y={12 - h * 11}
          width="3"
          height={h * 22}
          rx="1.5"
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
          animate={live ? { scaleY: [1, 0.35 + ((i * 37) % 60) / 100, 1.15, 0.6, 1] } : { scaleY: 1 }}
          transition={live ? { duration: 0.8, repeat: Infinity, ease: "easeInOut", delay: (i % 6) * 0.07 } : { duration: 0.3 }}
        />
      ))}
    </svg>
  );
}
