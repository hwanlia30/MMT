"use client";

import { motion } from "motion/react";
import { EASE, fadeUp } from "./motion";

// Fades and rises into view once. `delay` staggers items in a row.
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div {...fadeUp} transition={{ duration: 0.7, ease: EASE, delay }} className={className}>
      {children}
    </motion.div>
  );
}
