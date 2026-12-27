import Link from "next/link";
import { VerifiedBadge } from "@/components/teacher/VerifiedBadge";
import { loadTeachers, newTeachers } from "@/lib/teachers";
import { getT } from "@/lib/i18n/server";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { mentionsComposer } from "@/lib/composers";
import { formatDuration } from "@/lib/critiques";
import { LIBRARY_SELECT, libraryPieceLabel, type LibraryVideo } from "@/lib/library";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

const select = "rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm";
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function LibraryPage({ searchParams }: PageProps<"/library">) {
  const t = await getT();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("Video library")}</h1>
          <p className="text-sm text-zinc-600">
            {t("Teachers play the pieces you're learning and explain how they shape them. Find someone whose playing you like, then ask them for a critique.")}
          </p>
        </div>
      </div>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading…")}</p>}>
          <Library searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Library({ searchParams }: Pick<PageProps<"/library">, "searchParams">) {
  const t = await getT();
  const params = await searchParams;
  const filters = { instrument: one(params.instrument), composer: one(params.composer).trim(), q: one(params.q).trim(), verified: one(params.verified) === "1" };
  const { profile } = await getCurrentUser();
  const supabase = await createClient();

  let query = supabase.from("library_videos").select(LIBRARY_SELECT).eq("status", "published").order("created_at", { ascending: false });
  if (filters.instrument) query = query.eq("instrument_id", filters.instrument);
  const [{ data, error }, { data: instruments }, { teachers }] = await Promise.all([
    query.returns<LibraryVideo[]>(),
    supabase.from("instruments").select("id, name").order("id"),
    loadTeachers(supabase),
  ]);
  if (error) return <p className="text-sm text-red-700">{t("Could not load the library: {error}", { error: error.message })}</p>;

  // The pilot library is small, so composer and text filters run here.
  // The composer filter forgives small typos ("Tchaikovski").
  const q = filters.q.toLowerCase();
  const teacherOf = new Map(teachers.map((tc) => [tc.id, tc]));
  const matching = (data ?? []).filter(
    (v) =>
      mentionsComposer(libraryPieceLabel(v), filters.composer) &&
      (!q || [v.title, libraryPieceLabel(v), v.instructor?.display_name ?? ""].some((x) => x.toLowerCase().includes(q))) &&
      (!filters.verified || teacherOf.get(v.instructor?.id ?? "")?.badge),
  );
  // Verified teachers' videos first, then by the teacher's rating and critiques;
  // newest first within a teacher (the query order; the sort is stable).
  const rank = new Map(teachers.map((tc, i) => [tc.id, i]));
  const sorted = [...matching].sort((a, b) => (rank.get(a.instructor?.id ?? "") ?? 1e9) - (rank.get(b.instructor?.id ?? "") ?? 1e9));
  // Near the top: the newest video of 1–2 unverified, recently joined teachers.
  const freshTeachers = filters.verified || !sorted.some((v) => teacherOf.get(v.instructor?.id ?? "")?.badge)
    ? []
    : newTeachers(teachers.filter((tc) => sorted.some((v) => v.instructor?.id === tc.id)));
  const fresh = freshTeachers.map((tc) => sorted.find((v) => v.instructor?.id === tc.id)!);
  const videos = sorted.filter((v) => !fresh.includes(v));
  const card = (v: LibraryVideo) => (
    <Link href={`/library/${v.id}`} className="block space-y-1 p-4 hover:bg-zinc-50">
      <p className="font-medium">{v.title}</p>
      <p className="text-sm text-zinc-600">{libraryPieceLabel(v)}</p>
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-zinc-500">
        <span>{v.instructor?.display_name ?? t("Teacher")}</span>
        <VerifiedBadge badge={teacherOf.get(v.instructor?.id ?? "")?.badge} />
        <span>
          · {t(v.instruments.name)} · {formatDuration(v.duration_seconds)}
        </span>
      </p>
      <p className="line-clamp-2 text-sm text-zinc-700">{v.explanation}</p>
    </Link>
  );

  return (
    <>
      {profile?.role === "instructor" && (
        <div className="flex gap-3 text-sm">
          <Link href="/library/new" className="rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700">
            {t("Add a performance")}
          </Link>
          <Link href="/library/mine" className="rounded-md border border-zinc-300 px-4 py-2 font-medium hover:bg-white">
            {t("My videos")}
          </Link>
        </div>
      )}
      <form className="flex flex-wrap items-end gap-3 rounded-lg border border-zinc-200 bg-white p-4">
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          {t("Instrument")}
          <select name="instrument" defaultValue={filters.instrument} className={select}>
            <option value="">{t("All")}</option>
            {(instruments ?? []).map((i) => (
              <option key={i.id} value={i.id}>
                {t(i.name)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          {t("Composer")}
          <input name="composer" defaultValue={filters.composer} placeholder={t("Any composer")} className={select} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          {t("Search")}
          <input name="q" defaultValue={filters.q} placeholder={t("Piece, teacher…")} className={select} />
        </label>
        <label className="flex items-center gap-2 py-1.5 text-sm">
          <input type="checkbox" name="verified" value="1" defaultChecked={filters.verified} />
          {t("Verified only")}
        </label>
        <button className="rounded-md bg-zinc-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-zinc-700">{t("Find")}</button>
        <Link href="/library" className="py-1.5 text-sm text-zinc-600 hover:text-zinc-900">
          {t("Clear")}
        </Link>
      </form>

      {fresh.length > 0 && (
        <section className="space-y-2 rounded-xl bg-amber-50 p-4">
          <h2 className="font-bold">{t("New teachers")}</h2>
          <p className="text-sm text-zinc-600">{t("Recently joined and not verified yet. Watch them play and decide for yourself.")}</p>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {fresh.map((v) => (
              <li key={v.id} className="rounded-lg border border-zinc-200 bg-white">
                {card(v)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {videos.length === 0 && fresh.length === 0 ? (
        <p className="text-sm text-zinc-600">{t("No performances match yet.")}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((v) => (
            <li key={v.id} className="rounded-lg border border-zinc-200 bg-white">
              {card(v)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
