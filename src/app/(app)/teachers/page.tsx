import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { LIBRARY_SELECT, libraryPieceLabel, type LibraryVideo } from "@/lib/library";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { PriceList } from "@/components/pricing/PriceList";
import { getFx } from "@/lib/currency-server";
import { translateTexts } from "@/lib/machine-translate";
import { joinedText } from "@/lib/profile";
import { loadTeachers, ratingText } from "@/lib/teachers";

const chip = (on: boolean) =>
  `rounded-full border px-4 py-1.5 ${on ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white hover:border-zinc-900"}`;

export default async function MusiciansPage({ searchParams }: PageProps<"/teachers">) {
  const t = await getT();
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-extrabold tracking-tight">{t("Musicians")}</h1>
        <p className="text-sm text-zinc-600">
          {t("Choose your instrument and look through each teacher's portfolio: how they play, how they teach, and what students say. Looking is free.")}
        </p>
      </div>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading…")}</p>}>
          <Musicians searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Musicians({ searchParams }: Pick<PageProps<"/teachers">, "searchParams">) {
  const t = await getT();
  const { instrument } = await searchParams;
  const supabase = await createClient();
  const [{ teachers, instruments }, { data: videos }, fx] = await Promise.all([
    loadTeachers(supabase),
    supabase
      .from("library_videos")
      .select(LIBRARY_SELECT)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .returns<LibraryVideo[]>(),
    getFx(),
  ]);

  // Each teacher's performances, newest first.
  const videosOf = new Map<string, LibraryVideo[]>();
  for (const v of videos ?? []) {
    if (!v.instructor) continue;
    videosOf.set(v.instructor.id, [...(videosOf.get(v.instructor.id) ?? []), v]);
  }
  const shown = instrument ? teachers.filter((tc) => tc.instrument_ids.includes(Number(instrument))) : teachers;
  const translations = await translateTexts(shown.map((tc) => tc.background), t.locale);
  const instrumentName = instruments.find((i) => String(i.id) === instrument)?.name;

  return (
    <>
      <nav className="flex flex-wrap gap-2 text-sm" aria-label={t("Instrument")}>
        <Link href="/teachers" className={chip(!instrument)}>
          {t("All")}
        </Link>
        {instruments.map((i) => (
          <Link key={i.id} href={`/teachers?instrument=${i.id}`} className={chip(String(i.id) === instrument)}>
            {t(i.name)}
          </Link>
        ))}
      </nav>
      {shown.length === 0 ? (
        <p className="text-sm text-zinc-600">{instrumentName ? t("No {instrument} teachers yet.", { instrument: t(instrumentName) }) : t("No teachers yet.")}</p>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2">
          {shown.map((tc) => {
            const mine = videosOf.get(tc.id) ?? [];
            const name = tc.display_name ?? t("Teacher");
            return (
              <li key={tc.id}>
                <Link
                  href={`/teachers/${tc.id}`}
                  className="flex h-full flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-900 hover:shadow-md"
                >
                  <div className="flex items-center gap-3">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-zinc-900 text-lg font-bold text-amber-300">
                      {name.slice(0, 1).toUpperCase()}
                    </span>
                    <span>
                      <span className="block font-bold">{name}</span>
                      <span className="block text-sm text-zinc-600">
                        {tc.instrumentNames.map((n) => t(n)).join(", ") || t("Instruments not set yet")}
                      </span>
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500">
                    {ratingText(tc.rating, t)} · {t(mine.length === 1 ? "{n} performance" : "{n} performances", { n: mine.length })} · {joinedText(tc.created_at, t)}
                  </p>
                  {mine.length > 0 && (
                    <ul className="space-y-1 text-sm">
                      {mine.slice(0, 2).map((v) => (
                        <li key={v.id} className="truncate">
                          ▶ {libraryPieceLabel(v)}
                        </li>
                      ))}
                    </ul>
                  )}
                  <PriceList prices={tc.prices} fx={fx} compact />
                  {tc.background && <p className="line-clamp-2 flex-1 text-sm text-zinc-700">{translations[tc.background] ?? tc.background}</p>}
                  <span className="text-sm font-semibold">{t("View portfolio →")}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
