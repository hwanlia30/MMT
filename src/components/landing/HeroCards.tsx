"use client";

import { useT } from "@/lib/i18n/client";
import { useState } from "react";
import { AnimatedWaveform } from "./AnimatedWaveform";

// Example cards floating in the hero (demo content, not real data).
export function TeacherCard() {
  const t = useT();
  const [playing, setPlaying] = useState(false);
  return (
    <div className="w-72 rounded-2xl border border-cream/15 bg-ink/70 p-4 text-paper shadow-2xl shadow-black/40 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-maple font-display text-lg text-ink">SK</span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">Seo-yeon Kim</p>
          <p className="text-xs text-paper/60">{t("Violin")}</p>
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
        <span className="font-mono text-xs text-paper/50">1:24</span>
      </div>
    </div>
  );
}

export function CommentCard() {
  const t = useT();
  return (
    <div className="w-64 rounded-2xl bg-cream p-4 text-ink shadow-2xl shadow-black/40">
      <p className="font-mono text-xs text-wine">0:31 · Phrasing</p>
      <p className="mt-1.5 font-medium">{t("Lean into the high note.")}</p>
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
