"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { MotionConfig } from "motion/react";
import { useEffect } from "react";
import { useReduceMotion } from "./useReduceMotion";

// Smooth scrolling (lenis) and motion settings for the landing page. Both
// step aside when the visitor has asked their device to reduce motion.
export function Providers({ children }: { children: React.ReactNode }) {
  const reduce = useReduceMotion();
  useEffect(() => {
    if (reduce) return;
    const lenis = new Lenis({ autoRaf: true, lerp: 0.1 });
    return () => lenis.destroy();
  }, [reduce]);

  return <MotionConfig reducedMotion={reduce ? "always" : "never"}>{children}</MotionConfig>;
}
