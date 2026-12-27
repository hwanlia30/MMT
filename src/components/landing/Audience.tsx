import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { Bow, Violin } from "./Art";
import { Reveal } from "./Reveal";

export async function Audience() {
  const t = await getT();
  return (
    <section className="mx-auto grid max-w-6xl gap-5 px-5 pb-28 sm:px-8 sm:pb-36 md:grid-cols-2">
      <Reveal>
        <div className="relative flex h-full flex-col overflow-hidden rounded-3xl bg-wine p-8 text-cream sm:p-10">
          <Violin className="pointer-events-none absolute -bottom-10 -right-6 h-80 rotate-[22deg] text-cream/15" strokeWidth={2.5} />
          <p className="relative text-xs font-medium uppercase tracking-[0.25em] text-rosin">{t("For students")}</p>
          <h3 className="relative mt-5 max-w-sm font-display text-3xl font-light tracking-tight sm:text-4xl">{t("Learn from musicians you choose.")}</h3>
          <p className="relative mt-4 max-w-sm flex-1 text-cream/70">{t("Hear them first. Stay anonymous. Pay per critique.")}</p>
          <Link
            href="/signup/student"
            className="btn-press relative mt-10 inline-flex w-fit items-center gap-2 rounded-full bg-cream px-6 py-3 text-sm font-medium text-ink hover:bg-rosin"
          >
            {t("Join as a student")} <span aria-hidden>→</span>
          </Link>
        </div>
      </Reveal>
      <Reveal delay={0.15}>
        <div className="relative flex h-full flex-col overflow-hidden rounded-3xl bg-cream p-8 text-ink sm:p-10">
          <Bow className="pointer-events-none absolute -right-24 bottom-10 w-[115%] -rotate-[14deg] text-wood/30" strokeWidth={2.5} />
          <p className="relative text-xs font-medium uppercase tracking-[0.25em] text-wood">{t("For teachers")}</p>
          <h3 className="relative mt-5 max-w-sm font-display text-3xl font-light tracking-tight sm:text-4xl">{t("Teach the students who choose you.")}</h3>
          <p className="relative mt-4 max-w-sm flex-1 text-ink/60">{t("Your playing is your portfolio. Critique on your own schedule.")}</p>
          <Link
            href="/signup/teacher"
            className="btn-press relative mt-10 inline-flex w-fit items-center gap-2 rounded-full bg-ink px-6 py-3 text-sm font-medium text-cream hover:bg-wood"
          >
            {t("Join as a teacher")} <span aria-hidden>→</span>
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
