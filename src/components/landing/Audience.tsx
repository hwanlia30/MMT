import Link from "next/link";
import { Reveal } from "./Reveal";

const cards = [
  {
    eyebrow: "For students",
    title: "Learn from musicians you choose.",
    text: "Hear them first. Stay anonymous. Pay per critique.",
    href: "/signup/student",
    cta: "Join as a student",
    dark: true,
  },
  {
    eyebrow: "For teachers",
    title: "Teach the students who choose you.",
    text: "Your playing is your portfolio. Critique on your own schedule.",
    href: "/signup/teacher",
    cta: "Join as a teacher",
    dark: false,
  },
];

export function Audience() {
  return (
    <section className="mx-auto grid max-w-6xl gap-5 px-5 pb-28 sm:px-8 sm:pb-36 md:grid-cols-2">
      {cards.map((c, i) => (
        <Reveal key={c.href} delay={i * 0.15}>
          <div
            className={`flex h-full flex-col rounded-3xl p-8 sm:p-10 ${
              c.dark ? "bg-ink text-paper" : "border border-ink/10 bg-white text-ink"
            }`}
          >
            <p className="text-xs font-medium uppercase tracking-[0.25em] text-gold">{c.eyebrow}</p>
            <h3 className="mt-5 font-display text-3xl font-light tracking-tight sm:text-4xl">{c.title}</h3>
            <p className={`mt-4 flex-1 ${c.dark ? "text-paper/60" : "text-ink/60"}`}>{c.text}</p>
            <Link
              href={c.href}
              className={`mt-10 inline-flex w-fit items-center gap-2 rounded-full px-6 py-3 text-sm font-medium transition-colors ${
                c.dark ? "bg-paper text-ink hover:bg-gold" : "bg-ink text-paper hover:bg-ink/85"
              }`}
            >
              {c.cta} <span aria-hidden>→</span>
            </Link>
          </div>
        </Reveal>
      ))}
    </section>
  );
}
