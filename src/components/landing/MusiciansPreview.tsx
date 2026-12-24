"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { EASE, fadeUp } from "./motion";

// EXAMPLE CARDS: replace the names and instruments with real musicians, and put
// their photos at public/musicians/musician-1.jpg … musician-4.jpg (see media.ts).
const MUSICIANS = [
  { name: "Seo-yeon Kim", instrument: "Violin" },
  { name: "Daniel Park", instrument: "Cello" },
  { name: "Ji-ho Lee", instrument: "Piano" },
  { name: "Hana Choi", instrument: "Voice" },
];

export function MusiciansPreview({ photos }: { photos: (string | null)[] }) {
  return (
    <section className="mx-auto max-w-6xl px-5 py-28 sm:px-8 sm:py-36">
      <motion.div {...fadeUp} transition={{ duration: 0.7, ease: EASE }} className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.25em] text-gold">Musicians</p>
          <h2 className="mt-4 max-w-xl font-display text-4xl font-light tracking-tight sm:text-5xl">
            Hear them before you choose.
          </h2>
        </div>
        <Link href="/login?next=/teachers" className="text-sm font-medium underline-offset-4 hover:underline">
          See all musicians →
        </Link>
      </motion.div>
      <ul className="mt-14 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
        {MUSICIANS.map((m, i) => (
          <motion.li
            key={m.name}
            {...fadeUp}
            transition={{ duration: 0.7, ease: EASE, delay: i * 0.1 }}
          >
            <motion.div
              whileHover={{ y: -6 }}
              transition={{ duration: 0.5, ease: EASE }}
              className="group overflow-hidden rounded-2xl border border-ink/10 bg-white"
            >
              <div className="relative aspect-[4/5] overflow-hidden bg-ink">
                <div className="relative h-full w-full transition-transform duration-700 ease-out group-hover:scale-105">
                  {photos[i] ? (
                    <Image src={photos[i]} alt={`${m.name}, ${m.instrument}`} fill sizes="(min-width: 1024px) 25vw, 50vw" className="object-cover" />
                  ) : (
                    // Photo placeholder until public/musicians/musician-N.jpg exists.
                    <div className="flex h-full w-full items-end bg-[radial-gradient(ellipse_at_30%_20%,#3a3328_0%,#0e0e0d_70%)] p-4">
                      <span className="font-display text-5xl font-light text-paper/20">
                        {m.name
                          .split(" ")
                          .map((w) => w[0])
                          .join("")}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <div className="p-4">
                <p className="font-semibold">{m.name}</p>
                <p className="text-sm text-ink/55">{m.instrument}</p>
              </div>
            </motion.div>
          </motion.li>
        ))}
      </ul>
      <p className="mt-6 text-xs text-ink/40">Example profiles. Sign in to see real portfolios.</p>
    </section>
  );
}
