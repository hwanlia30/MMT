import Link from "next/link";
import { StatusMessages } from "@/components/auth/AuthForms";
import { MissedDeadline } from "./MissedDeadline";
import { getT } from "@/lib/i18n/server";
import { translateTexts } from "@/lib/machine-translate";
import { MIN_CRITIQUES_FOR_STATS } from "@/lib/profile";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { KIND_LABELS, focusLabel, formatDuration, goalLabel } from "@/lib/critiques";
import { pieceLabel } from "@/lib/requests";
import { fromRow, type SegmentRow } from "@/lib/segments";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { Review, type ReviewCritique } from "./Review";

export default async function SubmissionPage({ params, searchParams }: PageProps<"/submissions/[id]">) {
  const t = await getT();
  return (
    <div className="relative left-1/2 w-[min(100vw-2rem,1280px)] -translate-x-1/2 space-y-6">
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading…")}</p>}>
          <Submission params={params} searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

type RequestWithCritique = {
  id: string;
  status: string;
  due_at: string | null;
  missed_at: string | null;
  replaces_id: string | null;
  student_choice: "keep" | "switch" | "chat" | "outside" | null;
  instructor: { id: string; display_name: string | null } | null;
  // One critique per request, so Supabase returns a single object (or null
  // until it is delivered: students can't read drafts).
  critiques: {
    summary: string;
    studio_seconds: number | null;
    top_priority_ids: string[];
    rating: number | null;
    rating_comment: string | null;
    segments: SegmentRow[];
  } | null;
};

async function Submission({ params, searchParams }: Pick<PageProps<"/submissions/[id]">, "params" | "searchParams">) {
  const t = await getT();
  const { id } = await params;
  const { sent } = await searchParams;
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");

  const supabase = await createClient();
  const [{ data: s }, { data: requests }, { data: matches }, { data: balance }] = await Promise.all([
    supabase
      .from("submissions")
      .select(
        "id, kind, is_anonymous, goal, special_request, piece_text, target_schools, audition_date, focus_tags, duration_seconds, video_path, score_path, instrument_id, instruments(name), pieces(title, composers(name)), movements(number, title)",
      )
      .eq("id", id)
      .maybeSingle<{
        id: string;
        kind: string;
        is_anonymous: boolean;
        goal: string;
        special_request: string;
        piece_text: string | null;
        target_schools: string | null;
        audition_date: string | null;
        focus_tags: string[];
        duration_seconds: number;
        video_path: string;
        score_path: string | null;
        instrument_id: number;
        instruments: { name: string };
        pieces: { title: string; composers: { name: string } } | null;
        movements: { number: number; title: string } | null;
      }>(),
    // Critiques are visible to the student only once delivered (database rule).
    supabase
      .from("critique_requests")
      .select(
        "id, status, due_at, missed_at, replaces_id, student_choice, price_won, instructor:profiles!critique_requests_instructor_id_fkey(id, display_name), critiques(summary, studio_seconds, top_priority_ids, rating, rating_comment, segments(id, in_ms, out_ms, focus_tag, comment, demo_path))",
      )
      .eq("submission_id", id)
      .order("created_at")
      .returns<RequestWithCritique[]>(),
    supabase.from("matches").select("instructor_id, mode, parent_approved_at"),
    supabase.rpc("credit_balance"),
  ]);
  const teacherIds = [...new Set((requests ?? []).map((r) => r.instructor?.id).filter((x): x is string => !!x))];
  const { data: summaries } = await supabase.rpc("teacher_summaries");
  const deliveredBy = new Map(((summaries ?? []) as { instructor_id: string; delivered: number }[]).map((x) => [x.instructor_id, x.delivered]));

  if (!s) {
    return (
      <p className="text-sm text-zinc-600">
        {t("This submission isn't yours.")}{" "}
        <Link href="/critiques" className="underline">
          {t("Back")}
        </Link>
      </p>
    );
  }

  const demoPaths = [
    ...new Set(
      (requests ?? []).flatMap((r) => (r.critiques?.segments ?? []).map((g) => g.demo_path)).filter(
        (p): p is string => !!p,
      ),
    ),
  ];
  const [video, score, demos] = await Promise.all([
    supabase.storage.from("performances").createSignedUrl(s.video_path, 3600),
    s.score_path ? supabase.storage.from("scores").createSignedUrl(s.score_path, 3600) : Promise.resolve({ data: null }),
    demoPaths.length ? supabase.storage.from("demos").createSignedUrls(demoPaths, 3600) : Promise.resolve({ data: [] }),
  ]);
  const demoUrl = new Map((demos.data ?? []).map((d) => [d.path, d.signedUrl]));
  const modeOf = new Map((matches ?? []).map((m) => [m.instructor_id as string, m.mode as "chat" | "outside"]));
  const approvedOf = new Map((matches ?? []).map((m) => [m.instructor_id as string, !!m.parent_approved_at]));
  // Under 18: "outside the app" waits for a parent, and the contact goes to them.
  const { data: claims } = await supabase.auth.getClaims();
  const { data: me } = await supabase.from("profiles").select("is_minor").eq("id", claims?.claims.sub ?? "").maybeSingle();
  const isMinor = !!me?.is_minor;
  // Whether each teacher takes students outside the app, and (only where the
  // student chose that) their contact.
  const [offsite, contacts] = await Promise.all([
    Promise.all(teacherIds.map(async (id) => [id, (await supabase.rpc("teacher_accepts_offsite", { p_instructor_id: id })).data === true] as const)),
    Promise.all(
      teacherIds
        .filter((id) => modeOf.get(id) === "outside")
        .map(async (id) => {
          const { data } = await supabase.rpc("offsite_contact", { p_instructor_id: id }).maybeSingle<{ contact_kind: string; contact_value: string }>();
          return [id, data ? { kind: data.contact_kind, value: data.contact_value } : null] as const;
        }),
    ),
  ]);
  const acceptsOffsite = new Map(offsite);
  const contactOf = new Map(contacts);

  const critiques: ReviewCritique[] = (requests ?? []).map((r) => {
    const c = r.critiques;
    return {
      requestId: r.id,
      status: r.status,
      dueAt: r.due_at,
      missed: !!r.missed_at,
      teacherId: r.instructor?.id ?? null,
      teacherName: r.instructor?.display_name || (r.instructor ? t("Teacher") : t("Waiting for a teacher")),
      delivered: !!c,
      summary: c?.summary ?? "",
      studioSeconds:
        c && r.instructor && (deliveredBy.get(r.instructor.id) ?? 0) >= MIN_CRITIQUES_FOR_STATS ? (c.studio_seconds ?? null) : null,
      topPriorityIds: c?.top_priority_ids ?? [],
      rating: c?.rating ?? null,
      ratingComment: c?.rating_comment ?? null,
      matchMode: r.instructor ? (modeOf.get(r.instructor.id) ?? null) : null,
      minorApproval: !isMinor ? null : r.instructor && approvedOf.get(r.instructor.id) ? "approved" : "pending",
      acceptsOffsite: r.instructor ? (acceptsOffsite.get(r.instructor.id) ?? false) : false,
      contact: r.instructor ? (contactOf.get(r.instructor.id) ?? null) : null,
      choice: r.student_choice,
      segments: (c?.segments ?? [])
        .map(fromRow)
        .sort((a, b) => a.inMs - b.inMs)
        .map((g) => ({ ...g, demoUrl: g.demoPath ? (demoUrl.get(g.demoPath) ?? null) : null })),
    };
  });

  // The teachers' summaries and comments in the reader's language (DeepL).
  const translations = await translateTexts(
    critiques.flatMap((c) => [c.summary, ...c.segments.map((g) => g.comment)]),
    t.locale,
  );

  return (
    <>
      <div className="space-y-1">
        <Link href="/critiques" className="text-sm text-zinc-600 hover:underline">
          ← {t("My submissions")}
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">{pieceLabel(s)}</h1>
        <p className="text-sm text-zinc-600">
          {t(KIND_LABELS[s.kind] ?? s.kind)} · {t(s.instruments.name)} · {goalLabel(s.goal, t)}
          {s.target_schools && ` · ${s.target_schools}`} · {formatDuration(s.duration_seconds)} ·{" "}
          {s.focus_tags.map((f) => focusLabel(f, t)).join(", ")} · {s.is_anonymous ? t("sent anonymously") : t("sent with your name")}
          {score.data && (
            <>
              {" · "}
              <a href={score.data.signedUrl} target="_blank" className="underline">
                {t("score")}
              </a>
            </>
          )}
        </p>
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">
          <span className="font-medium">{t("Your request:")}</span> {s.special_request}
        </p>
      </div>
      <StatusMessages searchParams={searchParams} />
      {sent && (
        <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">
          {t("Sent. Each teacher's critique appears here when it's ready (within 5 business days).")}
        </p>
      )}
      {(requests ?? [])
        .filter((r) => r.missed_at && !(requests ?? []).some((x) => x.replaces_id === r.id))
        .slice(-1)
        .map((r) => (
          <MissedDeadline
            key={r.id}
            requestId={r.id}
            instrumentId={s.instrument_id}
            durationSeconds={s.duration_seconds}
            usedTeacherIds={teacherIds}
          />
        ))}
      {video.data ? (
        <Review videoUrl={video.data.signedUrl} critiques={critiques} tokens={balance ?? 0} instrumentId={s.instrument_id} translations={translations} />
      ) : (
        <p className="text-sm text-red-700">{t("Could not load your video.")}</p>
      )}
    </>
  );
}
