"use client";

import { motion } from "motion/react";
import { STAFF_NOTES } from "./Art";
import { useReduceMotion } from "./useReduceMotion";

// A long background staff whose notes drift slowly sideways (the lines stay).
export function DriftingStaff({ className, length = 2400, duration = 60, reverse = false }: { className?: string; length?: number; duration?: number; reverse?: boolean }) {
  const reduce = useReduceMotion();
  const gap = 12;
  const y = (step: number) => 72 - step * (gap / 2);
  // One extra 600-wide block so the loop is seamless.
  const notes = Array.from({ length: Math.ceil(length / 600) + 1 }, (_, r) => STAFF_NOTES.map(([x, st]) => [x + r * 600, st] as const)).flat();

  return (
    <svg viewBox={`0 0 ${length} 100`} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" className={className} aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1="0" x2={length} y1={72 - i * gap} y2={72 - i * gap} />
      ))}
      <motion.g
        initial={{ x: reverse ? -600 : 0 }}
        animate={reduce ? undefined : { x: reverse ? 0 : -600 }}
        transition={{ duration, repeat: Infinity, ease: "linear" }}
      >
        {notes.map(([x, step], i) => (
          <g key={i}>
            <ellipse cx={x} cy={y(step)} rx="6.5" ry="4.5" transform={`rotate(-20 ${x} ${y(step)})`} fill="currentColor" />
            <line x1={x + 6} y1={y(step)} x2={x + 6} y2={y(step) - 30} />
          </g>
        ))}
      </motion.g>
    </svg>
  );
}
