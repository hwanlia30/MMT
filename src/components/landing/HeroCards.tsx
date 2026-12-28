"use client";

import { useT } from "@/lib/i18n/client";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { AnimatedWaveform } from "./AnimatedWaveform";

// The examples the hero cards rotate through (demo content, not real people).
export const HERO_EXAMPLES = [
  { role: "A violinist", instrument: "Violin", time: "0:31", tag: "Phrasing", comment: "Lean into the high note.", length: "1:24" },
  { role: "A cellist", instrument: "Cello", time: "1:05", tag: "Bowing", comment: "Keep the bow closer to the bridge here.", length: "2:10" },
  { role: "A pianist", instrument: "Piano", time: "0:48", tag: "Pedalling", comment: "Change the pedal with the bass note.", length: "1:52" },
  { role: "A singer", instrument: "Voice", time: "0:22", tag: "Breath", comment: "Breathe before the phrase, not inside it.", length: "1:37" },
] as const;
export type HeroExample = (typeof HERO_EXAMPLES)[number];

const swap = { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -6 }, transition: { duration: 0.35 } };

export function TeacherCard({ example }: { example: HeroExample }) {
  const t = useT();
  const [playing, setPlaying] = useState(false);
  return (
    <div className="w-72 rounded-2xl border border-cream/15 bg-ink/70 p-4 text-paper shadow-2xl shadow-black/40 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-maple font-display text-lg text-ink" aria-hidden>
          ♪
        </span>
        <div className="min-w-0 flex-1" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={example.role} {...swap}>
              <p className="font-semibold leading-tight">{t(example.role)}</p>
              <p className="text-xs text-paper/60">{t(example.instrument)}</p>
            </motion.div>
          </AnimatePresence>
        </div>
        <span className="rounded-full bg-forest px-2.5 py-1 text-[11px] font-medium text-cream">{t("Taking critiques")}</span>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          aria-label={playing ? t("Pause sample") : t("Play sample")}
          aria-pressed={playing}
          onClick={() => setPlaying((p) => !p)}
          className="btn-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream text-ink hover:bg-rosin"
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <AnimatedWaveform playing={playing} className="h-7 flex-1 text-rosin" />
        <span className="font-mono text-xs text-paper/50">{example.length}</span>
      </div>
    </div>
  );
}

export function CommentCard({ example }: { example: HeroExample }) {
  const t = useT();
  return (
    <div className="w-64 rounded-2xl bg-cream p-4 text-ink shadow-2xl shadow-black/40">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={example.comment} {...swap}>
          <p className="font-mono text-xs text-wine">
            {example.time} · {t(example.tag)}
          </p>
          <p className="mt-1.5 font-medium">{t(example.comment)}</p>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export function PlayIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 14" className={`${className} translate-x-px`} fill="currentColor" aria-hidden>
      <path d="M1 1.5v11a.8.8 0 0 0 1.2.7l9-5.5a.8.8 0 0 0 0-1.4l-9-5.5A.8.8 0 0 0 1 1.5Z" />
    </svg>
  );
}

export function PauseIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 14" className={className} fill="currentColor" aria-hidden>
      <rect x="1.5" y="1" width="3.2" height="12" rx="1" />
      <rect x="7.3" y="1" width="3.2" height="12" rx="1" />
    </svg>
  );
}
