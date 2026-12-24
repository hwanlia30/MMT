"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { Cello, PianoKeys, SoundWaves, Violin } from "./Art";
import { EASE, fadeUp } from "./motion";

// EXAMPLE CARDS: replace the names, instruments and schools with real
// musicians, and put their photos at public/musicians/musician-1.jpg …
// musician-4.jpg (see media.ts). Until a photo exists, the card shows its
// colour and instrument drawing.
const MUSICIANS = [
  { name: "Seo-yeon Kim", instrument: "Violin", school: "Seoul National University", bg: "bg-wine", fg: "text-cream/80", art: "violin" },
  { name: "Daniel Park", instrument: "Cello", school: "Korea National University of Arts", bg: "bg-wood", fg: "text-cream/80", art: "cello" },
  { name: "Ji-ho Lee", instrument: "Piano", school: "Yonsei University", bg: "bg-forest", fg: "text-cream/80", art: "piano" },
  { name: "Hana Choi", instrument: "Voice", school: "Ewha Womans University", bg: "bg-maple", fg: "text-ink/70", art: "voice" },
] as const;

function InstrumentArt({ art }: { art: (typeof MUSICIANS)[number]["art"] }) {
  switch (art) {
    case "violin":
      return <Violin className="h-[78%] rotate-[16deg]" strokeWidth={2.2} />;
    case "cello":
      return <Cello className="h-[92%] -rotate-[10deg]" strokeWidth={2} />;
    case "piano":
      return <PianoKeys className="w-[72%]" strokeWidth={2.5} />;
    case "voice":
      return <SoundWaves className="w-[70%]" strokeWidth={3} />;
  }
}

export function MusiciansPreview({ photos }: { photos: (string | null)[] }) {
  return (
    <section className="mx-auto max-w-6xl px-5 py-28 sm:px-8 sm:py-36">
      <motion.div {...fadeUp} transition={{ duration: 0.7, ease: EASE }} className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.25em] text-wine">Musicians</p>
          <h2 className="mt-4 max-w-xl font-display text-4xl font-light tracking-tight sm:text-5xl">Hear them before you choose.</h2>
        </div>
        <Link href="/login?next=/teachers" className="text-sm font-medium underline-offset-4 hover:underline">
          See all musicians →
        </Link>
      </motion.div>
      <ul className="mt-14 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
        {MUSICIANS.map((m, i) => (
          <motion.li key={m.name} {...fadeUp} transition={{ duration: 0.7, ease: EASE, delay: i * 0.1 }}>
            <div className="group overflow-hidden rounded-2xl border border-wood/15 bg-white shadow-sm">
              <div className={`relative aspect-[4/5] overflow-hidden ${m.bg}`}>
                <div className="relative flex h-full w-full items-center justify-center transition-transform duration-700 ease-out group-hover:scale-105">
                  {photos[i] ? (
                    <Image src={photos[i]} alt={`${m.name}, ${m.instrument}`} fill sizes="(min-width: 1024px) 25vw, 50vw" className="object-cover" />
                  ) : (
                    // Placeholder until public/musicians/musician-N.jpg exists.
                    <span className={`flex h-full w-full items-center justify-center ${m.fg}`}>
                      <InstrumentArt art={m.art} />
                    </span>
                  )}
                </div>
              </div>
              <div className="p-4">
                <p className="font-semibold">{m.name}</p>
                <p className="text-sm text-ink/60">{m.instrument}</p>
                <p className="mt-1 truncate text-xs text-ink/45">{m.school}</p>
              </div>
            </div>
          </motion.li>
        ))}
      </ul>
      <p className="mt-6 text-xs text-ink/40">Example profiles. Sign in to see real portfolios.</p>
    </section>
  );
}
