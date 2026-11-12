import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { focusLabel, formatDuration, formatKst } from "@/lib/critiques";
import { REQUEST_SELECT, pieceLabel, type RequestRow } from "@/lib/requests";
import { fromRow, type SegmentRow } from "@/lib/segments";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { Studio } from "./Studio";

export default function StudioPage({ params }: PageProps<"/critiques/[id]/studio">) {
  // Wider than the normal page column: the Studio needs room for video + panels.
  return (
    <div className="relative left-1/2 w-[min(100vw-2rem,1440px)] -translate-x-1/2 space-y-4">
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading the Studio…</p>}>
          <StudioLoader params={params} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

type Files = { submissions: { video_path: string; score_path: string | null } };

async function StudioLoader({ params }: Pick<PageProps<"/critiques/[id]/studio">, "params">) {
  const { id } = await params;
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");

  const supabase = await createClient();
  const [{ data: request }, { data: files }, { data: critique }] = await Promise.all([
    supabase.from("critique_requests").select(REQUEST_SELECT).eq("id", id).maybeSingle<RequestRow>(),
    supabase
      .from("critique_requests")
      .select("instructor_id, submissions(video_path, score_path)")
      .eq("id", id)
      .maybeSingle<Files & { instructor_id: string | null }>(),
    supabase
      .from("critiques")
      .select("summary, top_priority_ids, status, updated_at, segments(id, in_ms, out_ms, focus_tag, comment, demo_path)")
      .eq("request_id", id)
      .maybeSingle<{
        summary: string;
        top_priority_ids: string[];
        status: "draft" | "delivered";
        updated_at: string;
        segments: SegmentRow[];
      }>(),
  ]);

  const mine = files?.instructor_id === profile.id;
  if (!request || !files || !(mine || profile.role === "admin") || request.status === "cancelled") {
    return (
      <p className="text-sm text-zinc-600">
        This critique isn&apos;t assigned to you.{" "}
        <Link href="/critiques" className="underline">
          Back to the queue
        </Link>
      </p>
    );
  }

  // Private links to the media, valid for an hour (the Studio renews them).
  const demoPaths = [...new Set((critique?.segments ?? []).map((s) => s.demo_path).filter((p): p is string => !!p))];
  const [video, score, demos] = await Promise.all([
    supabase.storage.from("performances").createSignedUrl(files.submissions.video_path, 3600),
    files.submissions.score_path
      ? supabase.storage.from("scores").createSignedUrl(files.submissions.score_path, 3600)
      : Promise.resolve({ data: null }),
    demoPaths.length ? supabase.storage.from("demos").createSignedUrls(demoPaths, 3600) : Promise.resolve({ data: [] }),
  ]);
  if (!video.data) return <p className="text-sm text-red-700">Could not load the student&apos;s video.</p>;

  const s = request.submissions;
  const readOnly = critique?.status === "delivered" || !mine;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link href="/critiques" className="text-sm text-zinc-600 hover:underline">
            ← Critique queue
          </Link>
          <h1 className="text-xl font-semibold tracking-tight">
            {s.student?.display_name || "Student"} · {pieceLabel(s)}
          </h1>
          <p className="text-sm text-zinc-600">
            {s.instruments.name} · {formatDuration(s.duration_seconds)} · {s.target_schools}, audition {s.audition_date}
            {request.due_at && ` · due ${formatKst(request.due_at)}`}
          </p>
        </div>
        <div className="text-right text-sm">
          <div className="text-zinc-600">Student asked to focus on</div>
          <div className="font-medium">{s.focus_tags.map(focusLabel).join(", ")}</div>
        </div>
      </div>
      {s.question && (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">
          <span className="font-medium">Student&apos;s question:</span> {s.question}
        </p>
      )}
      <p className="text-xs text-zinc-500 xl:hidden">The Studio works best on a computer with a wide screen.</p>
      <Studio
        requestId={id}
        userId={profile.id}
        readOnly={readOnly}
        videoUrl={video.data.signedUrl}
        videoPath={files.submissions.video_path}
        scoreUrl={score.data?.signedUrl ?? null}
        serverSavedAt={critique?.updated_at ?? null}
        demoUrls={Object.fromEntries(
          (demos.data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])),
        )}
        initialDraft={{
          summary: critique?.summary ?? "",
          topPriorityIds: critique?.top_priority_ids ?? [],
          segments: (critique?.segments ?? []).map(fromRow),
        }}
      />
    </>
  );
}
