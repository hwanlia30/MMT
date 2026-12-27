import Link from "next/link";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { LIBRARY_SELECT, libraryPieceLabel, type LibraryVideo } from "@/lib/library";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { PriceList } from "@/components/pricing/PriceList";
import { joinedText } from "@/lib/profile";
import { loadTeachers, ratingText } from "@/lib/teachers";

const chip = (on: boolean) =>
  `rounded-full border px-4 py-1.5 ${on ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white hover:border-zinc-900"}`;

export default function MusiciansPage({ searchParams }: PageProps<"/teachers">) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-extrabold tracking-tight">Musicians</h1>
        <p className="text-sm text-zinc-600">
          Choose your instrument and look through each teacher&apos;s portfolio: how they play, how they teach, and
          what students say. Looking is free.
        </p>
      </div>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
          <Musicians searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Musicians({ searchParams }: Pick<PageProps<"/teachers">, "searchParams">) {
  const { instrument } = await searchParams;
  const supabase = await createClient();
  const [{ teachers, instruments }, { data: videos }] = await Promise.all([
    loadTeachers(supabase),
    supabase
      .from("library_videos")
      .select(LIBRARY_SELECT)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .returns<LibraryVideo[]>(),
  ]);

  // Each teacher's performances, newest first.
  const videosOf = new Map<string, LibraryVideo[]>();
  for (const v of videos ?? []) {
    if (!v.instructor) continue;
    videosOf.set(v.instructor.id, [...(videosOf.get(v.instructor.id) ?? []), v]);
  }
  const shown = instrument ? teachers.filter((t) => t.instrument_ids.includes(Number(instrument))) : teachers;
  const instrumentName = instruments.find((i) => String(i.id) === instrument)?.name;

  return (
    <>
      <nav className="flex flex-wrap gap-2 text-sm" aria-label="Instrument">
        <Link href="/teachers" className={chip(!instrument)}>
          All
        </Link>
        {instruments.map((i) => (
          <Link key={i.id} href={`/teachers?instrument=${i.id}`} className={chip(String(i.id) === instrument)}>
            {i.name}
          </Link>
        ))}
      </nav>
      {shown.length === 0 ? (
        <p className="text-sm text-zinc-600">No {instrumentName ? `${instrumentName.toLowerCase()} ` : ""}teachers yet.</p>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2">
          {shown.map((t) => {
            const mine = videosOf.get(t.id) ?? [];
            const name = t.display_name ?? "Teacher";
            return (
              <li key={t.id}>
                <Link
                  href={`/teachers/${t.id}`}
                  className="flex h-full flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-900 hover:shadow-md"
                >
                  <div className="flex items-center gap-3">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-zinc-900 text-lg font-bold text-amber-300">
                      {name.slice(0, 1).toUpperCase()}
                    </span>
                    <span>
                      <span className="block font-bold">{name}</span>
                      <span className="block text-sm text-zinc-600">
                        {t.instrumentNames.join(", ") || "Instruments not set yet"}
                      </span>
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500">
                    {ratingText(t.rating)} · {mine.length} performance{mine.length === 1 ? "" : "s"} · {joinedText(t.created_at)}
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
                  <PriceList prices={t.prices} compact />
                  {t.background && <p className="line-clamp-2 flex-1 text-sm text-zinc-700">{t.background}</p>}
                  <span className="text-sm font-semibold">View portfolio →</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
