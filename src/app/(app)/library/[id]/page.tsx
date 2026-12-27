import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { Suspense } from "react";
import { MachineText } from "@/components/MachineText";
import { translateTexts } from "@/lib/machine-translate";
import { ReportButton } from "@/components/ReportButton";
import { SetupNotice } from "@/components/SetupNotice";
import { formatDuration } from "@/lib/critiques";
import { LIBRARY_SELECT, LIBRARY_STATUS_LABELS, libraryPieceLabel, splitPieceLabel, type LibraryVideo } from "@/lib/library";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { LibraryPlayer } from "./LibraryPlayer";
import { VerifiedBadge } from "@/components/teacher/VerifiedBadge";
import { loadBadges } from "@/lib/verification";

export default async function LibraryVideoPage({ params }: PageProps<"/library/[id]">) {
  const t = await getT();
  return (
    <div className="relative left-1/2 w-[min(100vw-2rem,1280px)] -translate-x-1/2 space-y-4">
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading…")}</p>}>
          <Video params={params} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Video({ params }: Pick<PageProps<"/library/[id]">, "params">) {
  const t = await getT();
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
        {t("This video isn't available.")}{" "}
        <Link href="/library" className="underline">
          {t("Back to the library")}
        </Link>
      </p>
    );
  }
  // Only signed-in people can play videos; links expire after an hour.
  const [signed, badges] = await Promise.all([
    profile ? supabase.storage.from("library").createSignedUrl(v.video_path, 3600) : null,
    loadBadges(supabase),
  ]);
  const badge = v.instructor ? badges.get(v.instructor.id) : null;
  const chapters = [...(v.library_chapters ?? [])].sort((a, b) => a.in_ms - b.in_ms);
  const translations = await translateTexts([v.explanation], t.locale);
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
          ← {t("Library")}
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">{v.title}</h1>
        <p className="text-sm text-zinc-600">
          {libraryPieceLabel(v)} · {t(v.instruments.name)} · {formatDuration(v.duration_seconds)} ·{" "}
          {v.instructor ? (
            <>
              <Link href={`/teachers/${v.instructor.id}`} className="underline">
                {v.instructor.display_name ?? t("Teacher")}
              </Link>{" "}
              <VerifiedBadge badge={badge} />
            </>
          ) : (
            t("Teacher")
          )}
        </p>
        {v.status !== "published" && (
          <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">
            {t(LIBRARY_STATUS_LABELS[v.status])}
            {v.review_note && `: ${v.review_note}`}
          </p>
        )}
      </div>

      {signed?.data ? (
        <LibraryPlayer src={signed.data.signedUrl} chapters={chapters} />
      ) : (
        <div className="grid aspect-video max-h-96 place-items-center rounded-lg bg-zinc-900 text-sm text-zinc-200">
          <Link href="/login" className="underline">
            {t("Sign in to watch this performance")}
          </Link>
        </div>
      )}

      <section className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4">
        <h2 className="font-semibold">{t("How I shape this piece")}</h2>
        <MachineText text={v.explanation} translated={translations[v.explanation]} className="whitespace-pre-wrap text-sm text-zinc-800" />
      </section>

      <div className="flex flex-wrap items-center gap-4">
        {(!profile || profile.role === "student") && v.instructor && (
          <Link href={requestHref} className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">
            {t("Request a critique from {name}", { name: v.instructor.display_name ?? t("this teacher") })}
          </Link>
        )}
        {profile && <ReportButton target="library_video" id={v.id} label={t("Report this video")} />}
      </div>
    </>
  );
}
