// Line drawings for the landing page (SVG, stroke = currentColor), so they take
// the colour of whatever they sit in. No clip art: drawn from the shapes of
// real instruments.

type ArtProps = { className?: string; strokeWidth?: number };

// Violin (and cello, at a bigger size with `endpin`). Strings are separate
// lines so the interactive version can pluck them.
export const VIOLIN_STRINGS = [
  { x1: 95, x2: 93.5 },
  { x1: 98.5, x2: 98 },
  { x1: 101.5, x2: 102 },
  { x1: 105, x2: 106.5 },
];
export const STRING_TOP = 62;
export const STRING_BOTTOM = 418;

export function ViolinBody({ endpin = false }: { endpin?: boolean }) {
  return (
    <>
      {/* Body: upper bout, C-bouts, lower bout */}
      <path d="M100 170 C130 170 162 190 162 235 C162 270 150 290 138 295 C127 304 127 356 138 365 C155 372 175 395 175 435 C175 475 145 500 100 500 C55 500 25 475 25 435 C25 395 45 372 62 365 C73 356 73 304 62 295 C50 290 38 270 38 235 C38 190 70 170 100 170 Z" />
      {/* Purfling (inner line) */}
      <path
        opacity="0.45"
        d="M100 178 C126 178 154 196 154 236 C154 266 144 284 133 290 C120 300 120 360 133 371 C149 378 167 398 167 435 C167 470 140 492 100 492 C60 492 33 470 33 435 C33 398 51 378 67 371 C80 360 80 300 67 290 C56 284 46 266 46 236 C46 196 74 178 100 178 Z"
      />
      {/* Neck and fingerboard */}
      <path d="M93 62 L107 62 L113 352 Q100 362 87 352 Z" />
      {/* Pegbox and scroll */}
      <path d="M94 62 L94 30 Q94 22 100 22 Q106 22 106 30 L106 62" />
      <path d="M100 22 C88 22 86 6 98 4 C110 2 113 16 104 18 C98 19 97 12 102 11" />
      <path d="M94 36 H84 M94 50 H84 M106 36 H116 M106 50 H116" />
      {/* F-holes */}
      <path d="M74 318 C64 330 82 344 74 360 C68 372 64 384 72 396" />
      <path d="M126 318 C136 330 118 344 126 360 C132 372 136 384 128 396" />
      <circle cx="74" cy="316" r="2.5" />
      <circle cx="72" cy="398" r="2.5" />
      <circle cx="126" cy="316" r="2.5" />
      <circle cx="128" cy="398" r="2.5" />
      {/* Bridge */}
      <path d="M80 392 Q100 378 120 392 M84 392 V398 M116 392 V398" />
      {/* Tailpiece */}
      <path d="M92 416 L108 416 L105 478 Q100 482 95 478 Z" />
      {endpin && <path d="M100 500 V540" />}
    </>
  );
}

export function Violin({ className, strokeWidth = 2, endpin = false }: ArtProps & { endpin?: boolean }) {
  return (
    <svg
      viewBox={endpin ? "0 0 200 545" : "0 0 200 505"}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <ViolinBody endpin={endpin} />
      {VIOLIN_STRINGS.map((s, i) => (
        <line key={i} x1={s.x1} y1={STRING_TOP} x2={s.x2} y2={STRING_BOTTOM} strokeWidth={strokeWidth * 0.5} />
      ))}
    </svg>
  );
}

export function Cello(props: ArtProps) {
  return <Violin {...props} endpin />;
}

export function Bow({ className, strokeWidth = 2 }: ArtProps) {
  return (
    <svg viewBox="0 0 600 60" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {/* Stick, curving gently toward the hair */}
      <path d="M30 22 Q300 6 572 16" />
      {/* Hair */}
      <path d="M58 38 L566 30" strokeWidth={strokeWidth * 0.6} />
      {/* Tip */}
      <path d="M572 16 Q586 18 582 28 L566 30" />
      {/* Frog, eye and screw */}
      <path d="M44 20 L74 19 L70 42 Q56 46 48 40 Z" />
      <circle cx="59" cy="31" r="3" />
      <path d="M30 22 L14 23 M18 18 V28" />
    </svg>
  );
}

// Five-line staff with a few notes. `notes` are [x, step] where step 0 is the
// bottom line and each step is half a space.
export const STAFF_NOTES: [number, number][] = [
  [60, 2], [120, 4], [180, 3], [240, 6], [300, 5], [360, 7], [420, 4], [480, 2], [540, 3],
];

// `length` makes a longer staff (the notes repeat), for backgrounds.
export function Staff({ className, strokeWidth = 1.5, length = 600 }: ArtProps & { length?: number }) {
  const gap = 12;
  const y = (step: number) => 72 - step * (gap / 2);
  const notes = Array.from({ length: Math.ceil(length / 600) }, (_, r) => STAFF_NOTES.map(([x, st]) => [x + r * 600, st] as const))
    .flat()
    .filter(([x]) => x < length);
  return (
    <svg viewBox={`0 0 ${length} 100`} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" className={className} aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1="0" x2={length} y1={72 - i * gap} y2={72 - i * gap} />
      ))}
      {notes.map(([x, step], i) => (
        <g key={i}>
          <ellipse cx={x} cy={y(step)} rx="6.5" ry="4.5" transform={`rotate(-20 ${x} ${y(step)})`} fill="currentColor" />
          <line x1={x + 6} y1={y(step)} x2={x + 6} y2={y(step) - 30} />
        </g>
      ))}
    </svg>
  );
}

// Bar heights for waveforms (0-1), fixed so the server and browser match.
export const WAVE = [0.35, 0.6, 0.45, 0.8, 0.55, 0.95, 0.7, 0.4, 0.65, 0.85, 0.5, 0.3, 0.6, 0.9, 0.75, 0.45, 0.55, 0.8, 0.4, 0.25, 0.5, 0.7, 0.6, 0.35];

export function Waveform({ className, bars = WAVE }: { className?: string; bars?: number[] }) {
  return (
    <svg viewBox={`0 0 ${bars.length * 6} 24`} preserveAspectRatio="none" fill="currentColor" className={className} aria-hidden>
      {bars.map((h, i) => (
        <rect key={i} x={i * 6 + 1} y={12 - h * 11} width="3" height={h * 22} rx="1.5" />
      ))}
    </svg>
  );
}

export function PianoKeys({ className, strokeWidth = 2 }: ArtProps) {
  const white = 7;
  const w = 40;
  const black = [0, 1, 3, 4, 5]; // after C, D, F, G, A
  return (
    <svg viewBox={`0 0 ${white * w + 4} 184`} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="round" className={className} aria-hidden>
      <rect x="2" y="2" width={white * w} height="180" rx="4" />
      {Array.from({ length: white - 1 }, (_, i) => (
        <line key={i} x1={2 + (i + 1) * w} y1="2" x2={2 + (i + 1) * w} y2="182" />
      ))}
      {black.map((i) => (
        <rect key={i} x={2 + (i + 1) * w - 12} y="2" width="24" height="110" rx="2" fill="currentColor" />
      ))}
    </svg>
  );
}

// Voice: a singer's sound spreading out in arcs.
export function SoundWaves({ className, strokeWidth = 2 }: ArtProps) {
  return (
    <svg viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" className={className} aria-hidden>
      <circle cx="40" cy="100" r="10" fill="currentColor" />
      {[36, 64, 92, 120].map((r, i) => (
        <path key={r} d={arc(r)} opacity={1 - i * 0.2} />
      ))}
    </svg>
  );
}

const round = (n: number) => Math.round(n * 10) / 10;
function arc(r: number) {
  const a = 0.9;
  return `M${round(40 + r * Math.cos(-a))} ${round(100 + r * Math.sin(-a))} A ${r} ${r} 0 0 1 ${round(40 + r * Math.cos(a))} ${round(100 + r * Math.sin(a))}`;
}
