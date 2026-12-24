"use client";

import { useAnimate } from "motion/react";
import { STRING_BOTTOM, STRING_TOP, VIOLIN_STRINGS, ViolinBody } from "./Art";
import { useReduceMotion } from "./useReduceMotion";

// The violin drawing, with strings that shimmer and wobble ("pluck") when the
// mouse passes over them, or when tapped on a phone.
export function InteractiveViolin({ className, strokeWidth = 2 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 200 505" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <ViolinBody />
      {VIOLIN_STRINGS.map((s, i) => (
        <PluckString key={i} x1={s.x1} x2={s.x2} strokeWidth={strokeWidth} />
      ))}
    </svg>
  );
}

function PluckString({ x1, x2, strokeWidth }: { x1: number; x2: number; strokeWidth: number }) {
  const [scope, animate] = useAnimate<SVGPathElement>();
  const reduce = useReduceMotion();
  const midX = (x1 + x2) / 2;
  const midY = (STRING_TOP + STRING_BOTTOM) / 2;
  // Same path shape every frame (a quadratic curve) so it can morph.
  const bent = (dx: number) => `M ${x1} ${STRING_TOP} Q ${midX + dx} ${midY} ${x2} ${STRING_BOTTOM}`;

  function pluck() {
    if (!scope.current) return;
    if (reduce) {
      animate(scope.current, { strokeOpacity: [1, 0.55] }, { duration: 0.4 });
      return;
    }
    animate(scope.current, { d: [bent(0), bent(5), bent(-4), bent(2.5), bent(-1.2), bent(0)] }, { duration: 0.7, ease: "easeOut" });
    animate(scope.current, { strokeOpacity: [1, 0.55], strokeWidth: [strokeWidth * 0.9, strokeWidth * 0.5] }, { duration: 0.7 });
  }

  return (
    <g>
      <path ref={scope} d={bent(0)} strokeWidth={strokeWidth * 0.5} strokeOpacity={0.55} />
      {/* Wider invisible line, so the string is easy to brush past */}
      <path d={bent(0)} stroke="transparent" strokeWidth={9} pointerEvents="stroke" onPointerOver={pluck} onPointerDown={pluck} />
    </g>
  );
}
