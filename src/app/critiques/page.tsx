import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { STATUS_LABELS, dueIn, focusLabel, formatDuration, formatKst, isOverdue } from "@/lib/critiques";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { REQUEST_SELECT, pieceLabel, type RequestRow } from "@/lib/requests";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { withdrawRequest } from "./actions";

const ACTIVE = ["unassigned", "assigned", "in_progress"];

export default function CritiquesPage({ searchParams }: PageProps<"/critiques">) {
  return (
    <div className="space-y-6">
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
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
  const { submitted, delivered } = await searchParams;

  const supabase = await createClient();
  const [{ data: balance }, { data: requests, error }] = await Promise.all([
    supabase.rpc("credit_balance"),
    supabase
      .from("critique_requests")
      .select(REQUEST_SELECT)
      .order("created_at", { ascending: false })
      .returns<RequestRow[]>(),
  ]);

  if (error) return <p className="text-sm text-red-700">Could not load critiques: {error.message}</p>;

  return profile.role === "instructor" ? (
    <InstructorQueue requests={requests ?? []} delivered={Boolean(delivered)} />
  ) : (
    <StudentRequests
      requests={requests ?? []}
      balance={balance ?? 0}
      submitted={Boolean(submitted)}
    />
  );
}

function StudentRequests({
  requests,
  balance,
  submitted,
}: {
  requests: RequestRow[];
  balance: number;
  submitted: boolean;
}) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">My submissions</h1>
      {submitted && (
        <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">
          Your performance was submitted. Its status below changes as the instructor works on it.
        </p>
      )}
      <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white p-4">
        <span className="text-sm">
          Credits remaining: <strong>{balance}</strong>
        </span>
        <Link
          href="/critiques/new"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Request a critique
        </Link>
      </div>

      {requests.length === 0 ? (
        <p className="text-sm text-zinc-600">You haven&apos;t submitted any performances yet.</p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
          {requests.map((r) => (
            <li key={r.id} className={`space-y-1 p-4 ${r.status === "cancelled" ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">{pieceLabel(r.submissions)}</span>
                <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs">{STATUS_LABELS[r.status]}</span>
              </div>
              <p className="text-sm text-zinc-600">
                {r.submissions.focus_tags.map(focusLabel).join(", ")} ·{" "}
                {formatDuration(r.submissions.duration_seconds)} · {r.submissions.target_schools}
              </p>
              <p className="text-xs text-zinc-500">
                Submitted {formatKst(r.created_at)}
                {r.instructor?.display_name && ` · Instructor: ${r.instructor.display_name}`}
                {r.due_at && ACTIVE.includes(r.status) && ` · Feedback due ${formatKst(r.due_at)}`}
              </p>
              {(r.status === "unassigned" || r.status === "assigned") && (
                <form action={withdrawRequest}>
                  <input type="hidden" name="request_id" value={r.id} />
                  <button className="text-xs text-zinc-600 underline hover:text-red-700">
                    Withdraw and get the credit back
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function InstructorQueue({ requests, delivered }: { requests: RequestRow[]; delivered: boolean }) {
  // Soonest deadline first (PRD v2 FR-1.3.4).
  const open = requests
    .filter((r) => ACTIVE.includes(r.status))
    .sort((a, b) => (a.due_at ?? "").localeCompare(b.due_at ?? ""));
  const done = requests.filter((r) => !ACTIVE.includes(r.status) && r.status !== "cancelled");

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Critique queue</h1>
      {delivered && (
        <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">
          Critique delivered. Thank you! The student can now see it.
        </p>
      )}
      {open.length === 0 && <p className="text-sm text-zinc-600">No critiques are waiting for you.</p>}
      {open.length > 0 && (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
          {open.map((r) => (
            <li key={r.id} className="space-y-1 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">
                  {r.submissions.student?.display_name || "Student"} · {pieceLabel(r.submissions)}
                </span>
                {r.due_at && (
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${
                      isOverdue(r.due_at) ? "bg-red-100 text-red-800" : "bg-zinc-100"
                    }`}
                  >
                    {dueIn(r.due_at)}
                  </span>
                )}
              </div>
              <p className="text-sm text-zinc-600">
                {r.submissions.instruments.name} · {r.submissions.focus_tags.map(focusLabel).join(", ")} ·{" "}
                {formatDuration(r.submissions.duration_seconds)} · {r.submissions.target_schools}, audition{" "}
                {r.submissions.audition_date}
              </p>
              {r.submissions.question && (
                <p className="text-sm text-zinc-700">&ldquo;{r.submissions.question}&rdquo;</p>
              )}
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs text-zinc-500">
                  {STATUS_LABELS[r.status]} · due {r.due_at && formatKst(r.due_at)}
                </span>
                <Link
                  href={`/critiques/${r.id}/studio`}
                  className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700"
                >
                  {r.status === "in_progress" ? "Continue in Studio" : "Open in Studio"}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <>
          <h2 className="pt-4 font-semibold">Delivered</h2>
          <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
            {done.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 p-4 text-sm">
                <span>
                  {r.submissions.student?.display_name || "Student"} · {pieceLabel(r.submissions)}
                </span>
                <Link href={`/critiques/${r.id}/studio`} className="text-zinc-600 underline">
                  View
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
