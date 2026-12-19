import Link from "next/link";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { formatDuration } from "@/lib/critiques";
import { LIBRARY_SELECT, libraryPieceLabel, type LibraryVideo } from "@/lib/library";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

const select = "rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm";
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function LibraryPage({ searchParams }: PageProps<"/library">) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Video library</h1>
          <p className="text-sm text-zinc-600">
            Teachers play the pieces you&apos;re learning and explain how they shape them. Find someone whose
            playing you like, then ask them for a critique.
          </p>
        </div>
      </div>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
          <Library searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Library({ searchParams }: Pick<PageProps<"/library">, "searchParams">) {
  const params = await searchParams;
  const filters = { instrument: one(params.instrument), composer: one(params.composer), q: one(params.q).trim() };
  const { profile } = await getCurrentUser();
  const supabase = await createClient();

  let query = supabase.from("library_videos").select(LIBRARY_SELECT).eq("status", "published").order("created_at", { ascending: false });
  if (filters.instrument) query = query.eq("instrument_id", filters.instrument);
  const [{ data, error }, { data: instruments }, { data: composers }] = await Promise.all([
    query.returns<LibraryVideo[]>(),
    supabase.from("instruments").select("id, name").order("id"),
    supabase.from("composers").select("id, name").order("name"),
  ]);
  if (error) return <p className="text-sm text-red-700">Could not load the library: {error.message}</p>;

  // The pilot library is small, so composer and text filters run here.
  const q = filters.q.toLowerCase();
  const videos = (data ?? []).filter(
    (v) =>
      (!filters.composer || String(v.pieces?.composer_id) === filters.composer) &&
      (!q || [v.title, libraryPieceLabel(v), v.instructor?.display_name ?? ""].some((t) => t.toLowerCase().includes(q))),
  );

  return (
    <>
      {profile?.role === "instructor" && (
        <div className="flex gap-3 text-sm">
          <Link href="/library/new" className="rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700">
            Add a performance
          </Link>
          <Link href="/library/mine" className="rounded-md border border-zinc-300 px-4 py-2 font-medium hover:bg-white">
            My uploads
          </Link>
        </div>
      )}
      <form className="flex flex-wrap items-end gap-3 rounded-lg border border-zinc-200 bg-white p-4">
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          Instrument
          <select name="instrument" defaultValue={filters.instrument} className={select}>
            <option value="">All</option>
            {(instruments ?? []).map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          Composer
          <select name="composer" defaultValue={filters.composer} className={select}>
            <option value="">All</option>
            {(composers ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          Search
          <input name="q" defaultValue={filters.q} placeholder="Piece, teacher…" className={select} />
        </label>
        <button className="rounded-md bg-zinc-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-zinc-700">Find</button>
        <Link href="/library" className="py-1.5 text-sm text-zinc-600 hover:text-zinc-900">
          Clear
        </Link>
      </form>

      {videos.length === 0 ? (
        <p className="text-sm text-zinc-600">No performances match yet.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((v) => (
            <li key={v.id} className="rounded-lg border border-zinc-200 bg-white">
              <Link href={`/library/${v.id}`} className="block space-y-1 p-4 hover:bg-zinc-50">
                <p className="font-medium">{v.title}</p>
                <p className="text-sm text-zinc-600">{libraryPieceLabel(v)}</p>
                <p className="text-xs text-zinc-500">
                  {v.instructor?.display_name ?? "Teacher"} · {v.instruments.name} · {formatDuration(v.duration_seconds)}
                </p>
                <p className="line-clamp-2 text-sm text-zinc-700">{v.explanation}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
