import Link from "next/link";
import { Suspense } from "react";
import { ReportButton } from "@/components/ReportButton";
import { SetupNotice } from "@/components/SetupNotice";
import { formatDuration } from "@/lib/critiques";
import { LIBRARY_SELECT, LIBRARY_STATUS_LABELS, libraryPieceLabel, splitPieceLabel, type LibraryVideo } from "@/lib/library";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { LibraryPlayer } from "./LibraryPlayer";

export default function LibraryVideoPage({ params }: PageProps<"/library/[id]">) {
  return (
    <div className="relative left-1/2 w-[min(100vw-2rem,1280px)] -translate-x-1/2 space-y-4">
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
          <Video params={params} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Video({ params }: Pick<PageProps<"/library/[id]">, "params">) {
  const { id } = await params;
  const { profile } = await getCurrentUser();
  const supabase = await createClient();
  const { data: v } = await supabase
    .from("library_videos")
    .select(`${LIBRARY_SELECT}, library_chapters(id, in_ms, out_ms, title, note)`)
    .eq("id", id)
    .maybeSingle<LibraryVideo>();

  if (!v) {
    return (
      <p className="text-sm text-zinc-600">
        This video isn&apos;t available.{" "}
        <Link href="/library" className="underline">
          Back to the library
        </Link>
      </p>
    );
  }
  // Only signed-in people can play videos; links expire after an hour.
  const signed = profile ? await supabase.storage.from("library").createSignedUrl(v.video_path, 3600) : null;
  const chapters = [...(v.library_chapters ?? [])].sort((a, b) => a.in_ms - b.in_ms);
  // Fill in the request form with this teacher and the same piece.
  const piece = splitPieceLabel(libraryPieceLabel(v));
  const requestHref = `/critiques/new?${new URLSearchParams({
    instrument: String(v.instrument_id),
    ...(v.instructor ? { instructor: v.instructor.id } : {}),
    ...piece,
  })}`;

  return (
    <>
      <div className="space-y-1">
        <Link href="/library" className="text-sm text-zinc-600 hover:underline">
          ← Library
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">{v.title}</h1>
        <p className="text-sm text-zinc-600">
          {libraryPieceLabel(v)} · {v.instruments.name} · {formatDuration(v.duration_seconds)} ·{" "}
          {v.instructor ? (
            <Link href={`/teachers/${v.instructor.id}`} className="underline">
              {v.instructor.display_name ?? "Teacher"}
            </Link>
          ) : (
            "Teacher"
          )}
        </p>
        {v.status !== "published" && (
          <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">
            {LIBRARY_STATUS_LABELS[v.status]}
            {v.review_note && `: ${v.review_note}`}
          </p>
        )}
      </div>

      {signed?.data ? (
        <LibraryPlayer src={signed.data.signedUrl} chapters={chapters} />
      ) : (
        <div className="grid aspect-video max-h-96 place-items-center rounded-lg bg-zinc-900 text-sm text-zinc-200">
          <Link href="/login" className="underline">
            Sign in to watch this performance
          </Link>
        </div>
      )}

      <section className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4">
        <h2 className="font-semibold">How I shape this piece</h2>
        <p className="whitespace-pre-wrap text-sm text-zinc-800">{v.explanation}</p>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        {(!profile || profile.role === "student") && v.instructor && (
          <Link href={requestHref} className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">
            Request a critique from {v.instructor.display_name ?? "this teacher"}
          </Link>
        )}
        {profile && <ReportButton target="library_video" id={v.id} label="Report this video" />}
      </div>
    </>
  );
}
