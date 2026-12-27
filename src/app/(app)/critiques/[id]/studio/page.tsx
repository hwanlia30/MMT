import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { ReportButton } from "@/components/ReportButton";
import { KIND_LABELS, focusLabel, formatDuration, formatKst, goalLabel } from "@/lib/critiques";
import {
  REQUEST_SELECT,
  instructorPieceLabel,
  studentLabel,
  type InstructorRequest,
  type RequestRow,
} from "@/lib/requests";
import { fromRow, type SegmentRow } from "@/lib/segments";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { Studio } from "./Studio";

export default async function StudioPage({ params }: PageProps<"/critiques/[id]/studio">) {
  const t = await getT();
  // Wider than the normal page column: the Studio needs room for video + panels.
  return (
    <div className="relative left-1/2 w-[min(100vw-2rem,1440px)] -translate-x-1/2 space-y-4">
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading the Studio…")}</p>}>
          <StudioLoader params={params} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

// What the Studio header shows about a request; built from instructor_requests()
// for teachers (no student identity on anonymous requests) or the tables for admins.
type Header = InstructorRequest;

async function loadRequest(supabase: Awaited<ReturnType<typeof createClient>>, id: string, isAdmin: boolean) {
  if (!isAdmin) {
    const { data } = await supabase.rpc("instructor_requests");
    return ((data ?? []) as InstructorRequest[]).find((r) => r.request_id === id) ?? null;
  }
  const { data: r } = await supabase.from("critique_requests").select(REQUEST_SELECT).eq("id", id).maybeSingle<RequestRow>();
  const { data: f } = await supabase.from("submissions").select("video_path, score_path").eq("id", r?.submissions.id ?? "").maybeSingle();
  if (!r || !f) return null;
  const s = r.submissions;
  return {
    request_id: r.id, status: r.status, assigned_at: r.assigned_at, due_at: r.due_at, created_at: r.created_at,
    student_code: r.student_code, student_name: s.student?.display_name ?? null, is_anonymous: s.is_anonymous,
    kind: s.kind, instrument: s.instruments.name, composer: s.pieces?.composers.name ?? null,
    piece_title: s.pieces?.title ?? null, movement_number: s.movements?.number ?? null,
    movement_title: s.movements?.title ?? null, piece_text: s.piece_text, goal: s.goal,
    special_request: s.special_request, focus_tags: s.focus_tags, target_schools: s.target_schools,
    audition_date: s.audition_date, duration_seconds: s.duration_seconds, video_path: f.video_path, score_path: f.score_path,
  } satisfies Header;
}

async function StudioLoader({ params }: Pick<PageProps<"/critiques/[id]/studio">, "params">) {
  const t = await getT();
  const { id } = await params;
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");

  const supabase = await createClient();
  const isAdmin = profile.role === "admin";
  const [request, { data: critique }] = await Promise.all([
    loadRequest(supabase, id, isAdmin),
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

  if (!request || request.status === "cancelled") {
    return (
      <p className="text-sm text-zinc-600">
        {t("This critique isn't assigned to you.")}{" "}
        <Link href="/critiques" className="underline">
          {t("Back to the queue")}
        </Link>
      </p>
    );
  }
  const mine = !isAdmin;

  // Private links to the media, valid for an hour (the Studio renews them).
  const demoPaths = [...new Set((critique?.segments ?? []).map((s) => s.demo_path).filter((p): p is string => !!p))];
  const [video, score, demos] = await Promise.all([
    supabase.storage.from("performances").createSignedUrl(request.video_path, 3600),
    request.score_path
      ? supabase.storage.from("scores").createSignedUrl(request.score_path, 3600)
      : Promise.resolve({ data: null }),
    demoPaths.length ? supabase.storage.from("demos").createSignedUrls(demoPaths, 3600) : Promise.resolve({ data: [] }),
  ]);
  if (!video.data) return <p className="text-sm text-red-700">{t("Could not load the student's video.")}</p>;

  const readOnly = critique?.status === "delivered" || !mine;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link href="/critiques" className="text-sm text-zinc-600 hover:underline">
            ← {t("Requests")}
          </Link>
          <h1 className="text-xl font-semibold tracking-tight">
            {studentLabel(request, t)} · {instructorPieceLabel(request)}
          </h1>
          <p className="text-sm text-zinc-600">
            {t(KIND_LABELS[request.kind] ?? request.kind)} · {t(request.instrument)} · {formatDuration(request.duration_seconds)} ·{" "}
            {goalLabel(request.goal, t)}
            {request.target_schools && ` (${request.target_schools})`}
            {request.audition_date && `, ${request.audition_date}`}
            {request.due_at && ` · ${t("Due {date}", { date: formatKst(request.due_at, t.locale) })}`}
          </p>
        </div>
        <div className="text-right text-sm">
          <div className="text-zinc-600">{t("Student asked to focus on")}</div>
          <div className="font-medium">{request.focus_tags.map((f) => focusLabel(f, t)).join(", ")}</div>
          {mine && <ReportButton target="student" id={request.request_id} label={t("Report a problem with this request")} />}
        </div>
      </div>
      <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">
        <span className="font-medium">{t("The student's request (answer this first):")}</span> {request.special_request}
      </p>
      {request.is_anonymous && (
        <p className="text-xs text-zinc-500">
          {t("Sent anonymously. Please don't try to identify the student, and never encourage them to leave their main teacher.")}
        </p>
      )}
      <p className="text-xs text-zinc-500 xl:hidden">{t("The Studio works best on a computer with a wide screen.")}</p>
      <Studio
        requestId={id}
        userId={profile.id}
        readOnly={readOnly}
        videoUrl={video.data.signedUrl}
        videoPath={request.video_path}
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
