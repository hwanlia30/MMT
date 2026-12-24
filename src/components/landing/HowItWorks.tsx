import { Reveal } from "./Reveal";

const steps = [
  { title: "Watch musicians play", text: "Browse portfolios. Hear how each teacher plays and explains." },
  { title: "Send one recording", text: "Choose a teacher. Get comments pinned to exact moments." },
  { title: "Keep the teacher who fits", text: "Continue with them. Or try someone else." },
];

export function HowItWorks() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-28 sm:px-8 sm:py-36">
      <Reveal>
        <p className="text-xs font-medium uppercase tracking-[0.25em] text-gold">How it works</p>
        <h2 className="mt-4 max-w-2xl font-display text-4xl font-light tracking-tight sm:text-5xl">
          Three steps. No guesswork.
        </h2>
      </Reveal>
      <ol className="mt-16 grid gap-12 md:grid-cols-3 md:gap-10">
        {steps.map((s, i) => (
          <li key={s.title}>
            <Reveal delay={i * 0.15} className="border-t border-ink/15 pt-6">
              <span className="font-display text-3xl font-light text-gold">0{i + 1}</span>
              <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-ink/60">{s.text}</p>
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}
