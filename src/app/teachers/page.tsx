import Link from "next/link";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { loadTeachers, ratingText } from "@/lib/teachers";

export default function TeachersPage({ searchParams }: PageProps<"/teachers">) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Teachers</h1>
        <p className="text-sm text-zinc-600">
          Experienced performers who critique recordings. Watch them play in the library, then try two or three
          with one free recording.
        </p>
      </div>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
          <Teachers searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Teachers({ searchParams }: Pick<PageProps<"/teachers">, "searchParams">) {
  const { instrument } = await searchParams;
  const supabase = await createClient();
  const [{ teachers, instruments }, { data: videos }] = await Promise.all([
    loadTeachers(supabase),
    supabase.from("library_videos").select("instructor_id").eq("status", "published"),
  ]);
  const videoCount = new Map<string, number>();
  for (const v of videos ?? []) videoCount.set(v.instructor_id, (videoCount.get(v.instructor_id) ?? 0) + 1);
  const shown = instrument ? teachers.filter((t) => t.instrument_ids.includes(Number(instrument))) : teachers;

  return (
    <>
      <nav className="flex flex-wrap gap-2 text-sm">
        <Link href="/teachers" className={`rounded-full border px-3 py-1 ${!instrument ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white"}`}>
          All
        </Link>
        {instruments.map((i) => (
          <Link
            key={i.id}
            href={`/teachers?instrument=${i.id}`}
            className={`rounded-full border px-3 py-1 ${String(i.id) === instrument ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white"}`}
          >
            {i.name}
          </Link>
        ))}
      </nav>
      {shown.length === 0 ? (
        <p className="text-sm text-zinc-600">No teachers here yet.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {shown.map((t) => (
            <li key={t.id} className="rounded-lg border border-zinc-200 bg-white">
              <Link href={`/teachers/${t.id}`} className="block space-y-1 p-4 hover:bg-zinc-50">
                <p className="font-medium">{t.display_name ?? "Teacher"}</p>
                <p className="text-sm text-zinc-600">{t.instrumentNames.join(", ") || "Instruments not set yet"}</p>
                <p className="text-xs text-zinc-500">
                  {ratingText(t.rating)} · {videoCount.get(t.id) ?? 0} library video{videoCount.get(t.id) === 1 ? "" : "s"}
                </p>
                {t.background && <p className="line-clamp-2 text-sm text-zinc-700">{t.background}</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
