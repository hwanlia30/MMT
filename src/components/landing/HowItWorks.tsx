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
          <p className="text-sm font-semibold">Seo-yeon Kim</p>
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
      <p className="text-xs text-ink/55">{t("To Seo-yeon Kim · 12:40")}</p>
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
  const [choice, setChoice] = useState<"keep" | "switch" | null>(null);
  const pick = (c: "keep" | "switch") => setChoice((cur) => (cur === c ? null : c));
  const look = (c: "keep" | "switch", on: string, off: string) =>
    choice === c ? `${on} ring-2 ring-rosin ring-offset-2 ring-offset-paper` : choice ? `${off} opacity-45` : off;
  return (
    <div className="rounded-xl border border-wood/15 bg-paper p-4 shadow-sm">
      <p className="font-display text-lg">{t("Keep learning with Seo-yeon?")}</p>
      <p className="mt-1 text-xs text-ink/55">{t("Her critique is ready. What next?")}</p>
      <div className="mt-4 grid gap-2">
        <button
          type="button"
          onClick={() => pick("keep")}
          aria-pressed={choice === "keep"}
          className={`btn-press rounded-full px-4 py-2.5 text-sm font-medium ${look("keep", "bg-forest text-cream", "bg-forest text-cream hover:bg-forest/85")}`}
        >
          {choice === "keep" ? t("Keeping Seo-yeon ✓") : t("Yes, keep her")}
        </button>
        <button
          type="button"
          onClick={() => pick("switch")}
          aria-pressed={choice === "switch"}
          className={`btn-press rounded-full border px-4 py-2.5 text-sm font-medium ${look("switch", "border-wine bg-wine text-cream", "border-ink/20 hover:border-ink/50")}`}
        >
          {choice === "switch" ? t("Finding someone new ✓") : t("Try someone else")}
        </button>
      </div>
    </div>
  );
}

const steps = [
  { title: "Watch musicians play", text: "Browse portfolios. Hear how each teacher plays and explains.", example: <PortfolioExample /> },
  { title: "Send one recording", text: "Choose a teacher. Get comments pinned to exact moments.", example: <SendExample /> },
  { title: "Keep the teacher who fits", text: "Continue with them. Or try someone else.", example: <KeepExample /> },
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
                <div className="mt-auto">{s.example}</div>
                </motion.div>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
