import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import {
  KIND_LABELS,
  STATUS_LABELS,
  dueIn,
  focusLabel,
  formatDuration,
  formatKst,
  goalLabel,
  isOverdue,
} from "@/lib/critiques";
import { instructorPieceLabel, pieceLabel, studentLabel, type InstructorRequest } from "@/lib/requests";
import { formatWon, teacherEarns } from "@/lib/pricing";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

const ACTIVE = ["unassigned", "assigned", "in_progress"];

export default async function CritiquesPage({ searchParams }: PageProps<"/critiques">) {
  const t = await getT();
  return (
    <div className="space-y-6">
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading…")}</p>}>
          <Critiques searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Critiques({ searchParams }: Pick<PageProps<"/critiques">, "searchParams">) {
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");
  if (profile.role === "admin") redirect("/admin");
  if (profile.role === "parent") redirect("/");
  const { delivered } = await searchParams;
  return profile.role === "instructor" ? <InstructorQueue delivered={Boolean(delivered)} /> : <StudentSubmissions />;
}

type StudentSubmission = {
  id: string;
  kind: string;
  goal: string;
  created_at: string;
  duration_seconds: number;
  piece_text: string | null;
  pieces: { title: string; composers: { name: string } } | null;
  movements: { number: number; title: string } | null;
  critique_requests: { id: string; status: string; instructor: { display_name: string | null } | null }[];
};

async function StudentSubmissions() {
  const t = await getT();
  const supabase = await createClient();
  const [{ data: balance }, { data: subs, error }] = await Promise.all([
    supabase.rpc("credit_balance"),
    supabase
      .from("submissions")
      .select(
        "id, kind, goal, created_at, duration_seconds, piece_text, pieces(title, composers(name)), movements(number, title), critique_requests(id, status, instructor:profiles!critique_requests_instructor_id_fkey(display_name))",
      )
      .order("created_at", { ascending: false })
      .returns<StudentSubmission[]>(),
  ]);
  if (error) return <p className="text-sm text-red-700">{t("Could not load your submissions: {error}", { error: error.message })}</p>;

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{t("My submissions")}</h1>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white p-4">
        <span className="text-sm">
          {t("Tokens:")} <strong>{(balance ?? 0).toLocaleString("en-US")}</strong>
        </span>
        <Link href="/critiques/new" className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">
          {t("Request a critique")}
        </Link>
      </div>
      {(subs ?? []).length === 0 ? (
        <p className="text-sm text-zinc-600">
          {t("You haven't sent a recording yet.")}{" "}
          <Link href="/teachers" className="underline">
            {t("Browse musicians")}
          </Link>
          {" · "}
          <Link href="/critiques/new" className="underline">
            {t("Request a critique")}
          </Link>
        </p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
          {(subs ?? []).map((s) => (
            <li key={s.id}>
              <Link href={`/submissions/${s.id}`} className="block space-y-1 p-4 hover:bg-zinc-50">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-medium">{pieceLabel(s)}</span>
                  <span className="text-xs text-zinc-500">
                    {t(KIND_LABELS[s.kind] ?? s.kind)} · {formatKst(s.created_at, t.locale)}
                  </span>
                </div>
                <p className="text-sm text-zinc-600">
                  {goalLabel(s.goal, t)} · {formatDuration(s.duration_seconds)}
                </p>
                <p className="flex flex-wrap gap-2 text-xs">
                  {s.critique_requests.map((r) => (
                    <span
                      key={r.id}
                      className={`rounded px-2 py-0.5 ${r.status === "delivered" || r.status === "rated" ? "bg-emerald-100 text-emerald-900" : "bg-zinc-100"}`}
                    >
                      {r.instructor?.display_name ?? t("Any teacher")}: {t(STATUS_LABELS[r.status] ?? r.status)}
                    </span>
                  ))}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

async function InstructorQueue({ delivered }: { delivered: boolean }) {
  const t = await getT();
  const supabase = await createClient();
  const [{ data, error }, { data: matches }, { data: offsite }, { data: priced }] = await Promise.all([
    supabase.rpc("instructor_requests"),
    supabase.rpc("list_matches"),
    // How to reach students who continue outside the app (a parent for under-18s).
    supabase.rpc("offsite_students"),
    // What each request was sold for (teachers can read their own requests).
    supabase.from("critique_requests").select("id, price_won, length_minutes"),
  ]);
  const priceOf = new Map((priced ?? []).map((r) => [r.id as string, r.price_won as number | null]));
  const earns = (id: string) => {
    const won = priceOf.get(id);
    return won ? t("You earn {won}", { won: formatWon(teacherEarns(won)) }) : null;
  };
  if (error) return <p className="text-sm text-red-700">{t("Could not load your requests: {error}", { error: error.message })}</p>;
  const requests = (data ?? []) as InstructorRequest[];
  const open = requests.filter((r) => ACTIVE.includes(r.status));
  const done = requests.filter((r) => !ACTIVE.includes(r.status));
  const students = (matches ?? []) as { id: number; created_at: string; mode: "chat" | "outside"; student_id: string; student_name: string | null }[];
  const offsiteOf = new Map(
    ((offsite ?? []) as { student_id: string; is_minor: boolean; approved: boolean; parent_name: string | null; parent_email: string | null }[]).map((o) => [o.student_id, o]),
  );

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{t("Requests")}</h1>
      {delivered && (
        <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">
          {t("Critique delivered. Thank you! The student can now see it.")}
        </p>
      )}
      {open.length === 0 && <p className="text-sm text-zinc-600">{t("No critiques are waiting for you.")}</p>}
      {open.length > 0 && (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
          {open.map((r) => (
            <li key={r.request_id} className="space-y-1 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">
                  {studentLabel(r, t)} · {instructorPieceLabel(r)}
                </span>
                {r.due_at && (
                  <span className={`rounded px-2 py-0.5 text-xs ${isOverdue(r.due_at) ? "bg-red-100 text-red-800" : "bg-zinc-100"}`}>
                    {dueIn(r.due_at, t)}
                  </span>
                )}
              </div>
              <p className="text-sm text-zinc-600">
                {t(KIND_LABELS[r.kind] ?? r.kind)} · {t(r.instrument)} · {goalLabel(r.goal, t)}
                {r.target_schools && ` (${r.target_schools})`} · {r.focus_tags.map((f) => focusLabel(f, t)).join(", ")} ·{" "}
                {formatDuration(r.duration_seconds)}
              </p>
              <p className="text-sm text-zinc-800">
                <span className="font-medium">{t("Request:")}</span> {r.special_request}
              </p>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs text-zinc-500">
                  {t(STATUS_LABELS[r.status] ?? r.status)} · {r.due_at && t("Due {date}", { date: formatKst(r.due_at, t.locale) })}
                  {earns(r.request_id) && <span className="ml-2 font-semibold text-emerald-800">{earns(r.request_id)}</span>}
                </span>
                <Link
                  href={`/critiques/${r.request_id}/studio`}
                  className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700"
                >
                  {r.status === "in_progress" ? t("Continue in Studio") : t("Open in Studio")}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <>
          <h2 className="pt-4 font-semibold">{t("Delivered")}</h2>
          <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
            {done.map((r) => (
              <li key={r.request_id} className="flex items-center justify-between gap-2 p-4 text-sm">
                <span>
                  {studentLabel(r, t)} · {instructorPieceLabel(r)}
                  {earns(r.request_id) && <span className="ml-2 text-xs font-semibold text-emerald-800">{earns(r.request_id)}</span>}
                </span>
                <Link href={`/critiques/${r.request_id}/studio`} className="text-zinc-600 underline">
                  {t("View")}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <h2 className="pt-4 font-semibold">{t("Students who chose to continue with you")}</h2>
      {students.length === 0 ? (
        <p className="text-sm text-zinc-600">
          {t("None yet. After reading your critique, a student can choose to continue with you.")}
        </p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
          {students.map((m) => (
            <li key={m.id} className="flex flex-wrap justify-between gap-2 p-4 text-sm">
              <span className="font-medium">{m.student_name ?? t("Student")}</span>
              <span className="text-zinc-600">
                {m.mode === "outside" ? t("Outside the app") : t("On VirtuosoConnect")} · {t("since {date}", { date: formatKst(m.created_at, t.locale) })} ·{" "}
                <Link href={`/messages?with=${m.student_id}`} className="underline">
                  {t("Chat")}
                </Link>
              </span>
              {m.mode === "outside" && offsiteOf.get(m.student_id)?.is_minor && (
                <span className="w-full text-xs text-zinc-600">
                  {offsiteOf.get(m.student_id)?.approved
                    ? t("Under 18: contact their parent or guardian, {name} ({email}).", {
                        name: offsiteOf.get(m.student_id)?.parent_name ?? t("Parent"),
                        email: offsiteOf.get(m.student_id)?.parent_email ?? "",
                      })
                    : t("Under 18: waiting for their parent or guardian to approve. Keep using the in-app chat until then.")}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
