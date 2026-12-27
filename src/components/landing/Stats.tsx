"use client";

import { useT } from "@/lib/i18n/client";
import { animate, useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { EASE } from "./motion";
import { useReduceMotion } from "./useReduceMotion";

// Edit these numbers freely.
const STATS = [
  { value: 5, label: "instruments", note: "Violin, viola, cello, piano and voice" },
  { value: 15, label: "minute recordings", note: "Play straight through, as in the real audition" },
  { value: 5, label: "business days", note: "From sending to your critique" },
];

export function Stats() {
  const t = useT();
  return (
    <section className="bg-wood text-cream">
      <dl className="mx-auto grid max-w-6xl gap-12 px-5 py-24 sm:grid-cols-3 sm:px-8">
        {STATS.map((s) => (
          <div key={s.label}>
            <dt className="sr-only">{t(s.label)}</dt>
            <dd>
              <span className="font-display text-6xl font-light tracking-tight text-cream sm:text-7xl">
                <CountUp to={s.value} />
              </span>
              <span className="mt-3 block font-semibold">{t(s.label)}</span>
              <span className="mt-1 block text-sm text-cream/65">{t(s.note)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// Counts from 0 once it scrolls into view.
function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -15% 0px" });
  const reduce = useReduceMotion();
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!inView || reduce) return;
    const controls = animate(0, to, { duration: 0.8, ease: EASE, onUpdate: (v) => setValue(Math.round(v)) });
    return () => controls.stop();
  }, [inView, reduce, to]);

  return <span ref={ref}>{reduce ? to : value}</span>;
}
