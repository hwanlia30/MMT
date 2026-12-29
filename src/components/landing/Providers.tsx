"use client";

import { ReactLenis } from "lenis/react";
import "lenis/dist/lenis.css";
import { MotionConfig } from "motion/react";
import { useReduceMotion } from "./useReduceMotion";

// Smooth scrolling (lenis) and motion settings for the landing page. Both
// step aside when the visitor has asked their device to reduce motion.
export function Providers({ children }: { children: React.ReactNode }) {
  const reduce = useReduceMotion();
  return (
    <MotionConfig reducedMotion={reduce ? "always" : "never"}>
      {reduce ? children : <ReactLenis root options={{ lerp: 0.1 }}>{children}</ReactLenis>}
    </MotionConfig>
  );
}
