"use client";

import { useT } from "@/lib/i18n/client";
import { motion } from "motion/react";
import { useState } from "react";
import { Violin, Waveform } from "./Art";
import { PlayIcon } from "./HeroCards";
import { EASE } from "./motion";
import { Reveal } from "./Reveal";

// Small examples of each part of the app (demo content).
function PortfolioExample() {
  const t = useT();
  return (
    <div className="overflow-hidden rounded-xl border border-wood/15 bg-paper shadow-sm">
      <div className="relative flex aspect-video items-center justify-center bg-[radial-gradient(ellipse_at_30%_30%,#8a5232_0%,#3a1a14_75%)]">
        <Violin className="absolute right-6 h-[85%] rotate-[18deg] text-cream/25" strokeWidth={2.5} />
        <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-cream/90 text-ink">
          <PlayIcon />
        </span>
        <span className="absolute bottom-2 right-2 rounded bg-ink/60 px-1.5 py-0.5 font-mono text-[10px] text-cream">3:12</span>
      </div>
      <div className="flex items-center justify-between p-3">
        <div>
          <p className="text-sm font-semibold">{t("A violinist")}</p>
          <p className="text-xs text-ink/55">{t("Violin · Bach, Partita No. 2")}</p>
        </div>
        <span className="rounded-full bg-forest/10 px-2 py-0.5 text-[11px] font-medium text-forest">{t("Portfolio")}</span>
      </div>
    </div>
  );
}

function SendExample() {
  const t = useT();
  const [sent, setSent] = useState(false);
  return (
    <div className="rounded-xl border border-wood/15 bg-paper p-4 shadow-sm">
      <p className="text-sm font-semibold">my-audition-take-3.mp4</p>
      <p className="text-xs text-ink/55">{t("To your teacher · 12:40")}</p>
      <Waveform className="mt-4 h-10 w-full text-maple" />
      <button
        type="button"
        onClick={() => setSent((v) => !v)}
        aria-pressed={sent}
        className={`btn-press mt-4 w-full rounded-full px-4 py-2.5 text-sm font-medium text-cream ${
          sent ? "bg-forest hover:bg-forest/85" : "bg-wine hover:bg-wine/85"
        }`}
      >
        {sent ? t("Sent ✓") : t("Send")}
      </button>
    </div>
  );
}

function KeepExample() {
  const t = useT();
  const [choice, setChoice] = useState<"stay" | "switch" | null>(null);
  const pick = (c: "stay" | "switch") => setChoice((cur) => (cur === c ? null : c));
  const look = (c: "stay" | "switch", on: string, off: string) =>
    choice === c ? `${on} ring-2 ring-rosin ring-offset-2 ring-offset-paper` : choice ? `${off} opacity-45` : off;
  return (
    <div className="rounded-xl border border-wood/15 bg-paper p-4 shadow-sm">
      <p className="font-display text-lg">{t("Continue with your teacher?")}</p>
      <div className="mt-4 grid gap-2">
        <button
          type="button"
          onClick={() => pick("stay")}
          aria-pressed={choice === "stay"}
          className={`btn-press rounded-full px-4 py-2.5 text-sm font-medium ${look("stay", "bg-forest text-cream", "bg-forest text-cream hover:bg-forest/85")}`}
        >
          {choice === "stay" ? t("Chat with them in the app ✓") : t("Continue with them")}
        </button>
        <button
          type="button"
          onClick={() => pick("switch")}
          aria-pressed={choice === "switch"}
          className={`btn-press rounded-full border px-4 py-2.5 text-sm font-medium ${look("switch", "border-wine bg-wine text-cream", "border-ink/20 hover:border-ink/50")}`}
        >
          {choice === "switch" ? t("Finding someone new ✓") : t("Try another teacher")}
        </button>
      </div>
    </div>
  );
}

// Small line drawings for each step, in the same warm style as the hero.
function ListenArt() {
  return (
    <svg viewBox="0 0 160 80" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-20 w-40" aria-hidden>
      {/* an ear-like curve listening to sound waves and a note */}
      <path d="M38 22c-10 0-17 8-17 18 0 7 4 11 7 15 2 3 2 7 6 9 5 2 10-1 11-6" />
      <path d="M33 36c0-4 3-7 6-7s6 3 6 7c0 3-2 5-4 6" />
      <path d="M62 30c4 6 4 14 0 20M72 24c7 10 7 22 0 32M82 18c10 14 10 30 0 44" />
      <ellipse cx="118" cy="52" rx="7" ry="5" transform="rotate(-20 118 52)" fill="currentColor" />
      <path d="M124.5 50V20l16 5" />
      <ellipse cx="134" cy="56" rx="7" ry="5" transform="rotate(-20 134 56)" fill="currentColor" opacity="0.5" />
    </svg>
  );
}

function PinArt() {
  return (
    <svg viewBox="0 0 160 80" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-20 w-40" aria-hidden>
      {/* a waveform with a comment pinned to one moment */}
      {[14, 24, 34, 44, 54, 64, 74, 84, 94, 104, 114, 124, 134, 144].map((x, i) => {
        const h = [10, 18, 12, 24, 16, 30, 22, 14, 26, 18, 12, 20, 14, 8][i];
        return <path key={x} d={`M${x} ${60 - h / 2}v${h}`} opacity={x === 84 ? 1 : 0.55} />;
      })}
      <path d="M84 40V22" />
      <rect x="66" y="6" width="56" height="16" rx="8" />
      <path d="M74 14h28" opacity="0.6" />
    </svg>
  );
}

function PairArt() {
  return (
    <svg viewBox="0 0 160 80" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-20 w-40" aria-hidden>
      {/* two notes joined by a beam: a student and a teacher who fit */}
      <ellipse cx="58" cy="60" rx="9" ry="6.5" transform="rotate(-20 58 60)" fill="currentColor" />
      <ellipse cx="102" cy="52" rx="9" ry="6.5" transform="rotate(-20 102 52)" fill="currentColor" />
      <path d="M66.5 57V22M110.5 49V16" />
      <path d="M66.5 22l44-6M66.5 30l44-6" strokeWidth={4} />
      <path d="M30 40c6-8 12-8 18 0M124 34c6-8 12-8 18 0" opacity="0.5" />
    </svg>
  );
}

const steps = [
  { title: "Watch musicians play", text: "Browse portfolios. Hear how each teacher plays and explains.", art: <ListenArt />, example: <PortfolioExample /> },
  { title: "Send one recording", text: "Choose a teacher. Get comments pinned to exact moments.", art: <PinArt />, example: <SendExample /> },
  { title: "Keep the teacher who fits", text: "Continue with them. Or try someone else.", art: <PairArt />, example: <KeepExample /> },
];

export function HowItWorks() {
  const t = useT();
  return (
    <section className="bg-cream">
      <div className="mx-auto max-w-6xl px-5 py-28 sm:px-8 sm:py-36">
        <Reveal>
          <p className="text-xs font-medium uppercase tracking-[0.25em] text-wine">{t("How it works")}</p>
          <h2 className="mt-4 max-w-2xl font-display text-4xl font-light tracking-tight sm:text-5xl">{t("Three steps. No guesswork.")}</h2>
        </Reveal>
        <ol className="mt-16 grid gap-10 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title}>
              <Reveal delay={i * 0.15} className="h-full">
                <motion.div
                  whileHover={{ y: -6 }}
                  whileTap={{ y: -3 }}
                  transition={{ duration: 0.4, ease: EASE }}
                  className="flex h-full flex-col gap-6 rounded-2xl bg-paper/60 p-5 shadow-sm ring-1 ring-wood/10 transition-shadow duration-500 hover:shadow-lg"
                >
                <div>
                  <span className="font-display text-3xl font-light text-maple">0{i + 1}</span>
                  <h3 className="mt-3 text-lg font-semibold">{t(s.title)}</h3>
                  <p className="mt-1 text-ink/60">{t(s.text)}</p>
                </div>
                {/* The drawing takes up whatever room is left, so the example
                    cards line up at the bottom without an empty gap. */}
                <div className="flex flex-1 items-center justify-center text-maple/70">{s.art}</div>
                <div>{s.example}</div>
                </motion.div>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
