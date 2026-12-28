"use client";

import { motion, useTransform, type MotionValue } from "motion/react";
import { EASE } from "./motion";
import { useReduceMotion } from "./useReduceMotion";

// A hero card that drifts slowly up and down, tilts toward the mouse
// (parallax; `depth` sets how much) and lifts on hover or tap.
export function FloatingCard({
  children,
  mouseX,
  mouseY,
  depth = 1,
  delay = 0,
}: {
  children: React.ReactNode;
  mouseX: MotionValue<number>;
  mouseY: MotionValue<number>;
  depth?: number;
  delay?: number;
}) {
  const reduce = useReduceMotion();
  // Tilts slightly toward the mouse.
  const rotateY = useTransform(mouseX, (v) => v * 7 * depth);
  const rotateX = useTransform(mouseY, (v) => -v * 7 * depth);
  const x = useTransform(mouseX, (v) => v * 10 * depth);
  const y = useTransform(mouseY, (v) => v * 10 * depth);

  return (
    <motion.div
      animate={reduce ? undefined : { y: [0, -10, 0] }}
      transition={{ duration: 6 + depth, repeat: Infinity, ease: "easeInOut", delay }}
      style={{ perspective: 800 }}
    >
      <motion.div
        style={reduce ? undefined : { rotateX, rotateY, x, y }}
        whileHover={{ y: -8, scale: 1.02 }}
        whileTap={{ y: -6, scale: 1.01 }}
        transition={{ duration: 0.4, ease: EASE }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
