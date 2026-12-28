import Link from "next/link";
import { WON_PER_TOKEN, formatWon } from "@/lib/pricing";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { StatusMessages } from "@/components/auth/AuthForms";
import {
  KIND_LABELS,
  MUSICIAN_TYPES,
  STATUS_LABELS,
  dueIn,
  focusLabel,
  formatDuration,
  formatKst,
  goalLabel,
  isOverdue,
} from "@/lib/critiques";
import { LIBRARY_SELECT, libraryPieceLabel, type LibraryVideo } from "@/lib/library";
import { REQUEST_SELECT, pieceLabel, type RequestRow } from "@/lib/requests";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import {
  assignRequest,
  changeCredits,
  resolveReport,
  reviewLibraryVideo,
  setRole,
  setMinor,
  setSuspended,
} from "./actions";
import { Verifications } from "./Verifications";

type UserRow = {
  id: string;
  email: string;
  display_name: string | null;
  role: "student" | "instructor" | "admin";
  credits: number;
  instrument_ids: number[];
  suspended: boolean;
  musician_type: string | null;
};

type Report = {
  id: number;
  reporter_id: string;
  target_type: "critique" | "library_video" | "instructor" | "student" | "message";
  target_id: string;
  reason: string;
  status: string;
  outcome: string | null;
  escalated: boolean;
  admin_note: string | null;
  created_at: string;
};

type LogRow = { id: number; admin_id: string | null; action: string; target: string | null; detail: unknown; created_at: string };
type MatchRow = { id: number; created_at: string; mode: string; student_name: string | null; instructor_name: string | null };

const small = "rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm";
const button = "rounded-md bg-zinc-900 px-3 py-1 text-sm font-medium text-white hover:bg-zinc-700";
const card = "divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white";

const OUTCOMES = [
  ["no_action", "No action"],
  ["warning", "Warning"],
  ["content_removed", "Content removed"],
  ["account_suspended", "Account suspended"],
] as const;

export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">Pilot console</h1>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
          <StatusMessages searchParams={searchParams} />
          <Console />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Console() {
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");
  if (profile.role !== "admin") return <p className="text-sm text-zinc-600">Admins only.</p>;

  const supabase = await createClient();
  const [requests, users, minorRows, pending, reports, matches, log, instruments] = await Promise.all([
    supabase
      .from("critique_requests")
      .select(REQUEST_SELECT)
      .in("status", ["unassigned", "assigned", "in_progress"])
      .order("created_at")
      .returns<RequestRow[]>(),
    supabase.rpc("admin_list_users"),
    supabase.from("profiles").select("id").eq("is_minor", true),
    supabase
      .from("library_videos")
      .select(LIBRARY_SELECT)
      .eq("status", "pending")
      .order("created_at")
      .returns<LibraryVideo[]>(),
    supabase.from("reports").select("*").order("created_at", { ascending: false }).limit(50).returns<Report[]>(),
    supabase.rpc("list_matches"),
    supabase.from("admin_log").select("*").order("id", { ascending: false }).limit(30).returns<LogRow[]>(),
    supabase.from("instruments").select("id, name"),
  ]);
  if (requests.error) return <p className="text-sm text-red-700">Could not load requests: {requests.error.message}</p>;

  const people = (users.data ?? []) as UserRow[];
  const nameOf = new Map(people.map((u) => [u.id, u.display_name || u.email]));
  const instrumentName = new Map((instruments.data ?? []).map((i) => [i.id, i.name]));
  const minors = new Set((minorRows.data ?? []).map((m) => m.id as string));
  const instructors = people.filter((u) => u.role === "instructor" && !u.suspended);
  const openReports = (reports.data ?? []).filter((r) => r.status === "open");
  const doneReports = (reports.data ?? []).filter((r) => r.status !== "open").slice(0, 10);
  // Unassigned first, then by deadline.
  const queue = [...(requests.data ?? [])].sort(
    (a, b) =>
      Number(b.status === "unassigned") - Number(a.status === "unassigned") ||
      (a.due_at ?? "").localeCompare(b.due_at ?? ""),
  );

  return (
    <>
      <nav className="flex flex-wrap gap-3 text-sm">
        {[
          ["#requests", `Requests (${queue.length})`],
          ["#library", `Library review (${(pending.data ?? []).length})`],
          ["#verification", "Verification"],
          ["#orchestras", "Orchestras"],
          ["#reports", `Reports (${openReports.length} open)`],
          ["#people", `People (${people.length})`],
          ["#matches", "Matches"],
          ["#log", "Admin log"],
        ].map(([href, text]) => (
          <a key={href} href={href} className="rounded-full border border-zinc-300 bg-white px-3 py-1 hover:bg-zinc-100">
            {text}
          </a>
        ))}
      </nav>

      <section id="requests" className="space-y-3">
        <h2 className="text-lg font-semibold">Open requests ({queue.length})</h2>
        {queue.length === 0 && <p className="text-sm text-zinc-600">Nothing waiting.</p>}
        <ul className={card}>
          {queue.map((r) => (
            <li key={r.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">
                  {r.submissions.student?.display_name || "Student"} ({r.student_code}) · {pieceLabel(r.submissions)}
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-xs ${
                    r.status === "unassigned"
                      ? "bg-amber-100 text-amber-900"
                      : r.due_at && isOverdue(r.due_at)
                        ? "bg-red-100 text-red-800"
                        : "bg-zinc-100"
                  }`}
                >
                  {STATUS_LABELS[r.status]}
                  {r.due_at && ` · ${dueIn(r.due_at)}`}
                </span>
              </div>
              <p className="text-sm text-zinc-600">
                {KIND_LABELS[r.submissions.kind]} · {r.submissions.is_anonymous ? "anonymous" : "named"} ·{" "}
                {r.submissions.instruments.name} · {goalLabel(r.submissions.goal)} ·{" "}
                {r.submissions.focus_tags.map((f) => focusLabel(f)).join(", ")} · {formatDuration(r.submissions.duration_seconds)} ·
                submitted {formatKst(r.created_at)}
                {r.instructor?.display_name && ` · ${r.instructor.display_name}`}
              </p>
              <p className="text-sm">“{r.submissions.special_request}”</p>
              {r.status !== "in_progress" && (
                <form action={assignRequest} className="flex items-center gap-2">
                  <input type="hidden" name="request_id" value={r.id} />
                  <select name="instructor_id" required className={small} defaultValue="">
                    <option value="" disabled>
                      {r.status === "unassigned" ? "Assign to…" : "Reassign to…"}
                    </option>
                    {instructors.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.display_name || i.email} ({i.instrument_ids.map((x) => instrumentName.get(x)).join(", ") || "no instrument"})
                      </option>
                    ))}
                  </select>
                  <button className={button}>{r.status === "unassigned" ? "Assign" : "Reassign"}</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section id="library" className="space-y-3">
        <h2 className="text-lg font-semibold">Library videos waiting for review ({(pending.data ?? []).length})</h2>
        {(pending.data ?? []).length === 0 && <p className="text-sm text-zinc-600">Nothing to review.</p>}
        <ul className={card}>
          {(pending.data ?? []).map((v) => (
            <li key={v.id} className="space-y-2 p-4 text-sm">
              <p>
                <Link href={`/library/${v.id}`} target="_blank" className="font-medium underline">
                  {v.title}
                </Link>{" "}
                · {libraryPieceLabel(v)} · {v.instructor?.display_name} · {formatDuration(v.duration_seconds)}
              </p>
              <p className="line-clamp-3 text-zinc-700">{v.explanation}</p>
              <form action={reviewLibraryVideo} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={v.id} />
                <input name="note" placeholder="Reason (needed to reject)" className={`${small} w-64`} />
                <button name="status" value="published" className={button}>
                  Publish
                </button>
                <button name="status" value="rejected" className="rounded-md border border-red-300 px-3 py-1 text-sm text-red-800">
                  Reject
                </button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <Verifications nameOf={nameOf} />

      <section id="reports" className="space-y-3">
        <h2 className="text-lg font-semibold">Open reports ({openReports.length})</h2>
        <p className="text-xs text-zinc-500">
          Goal: an outcome within 2 days. Escalate harassment, threats or anything about a minor&apos;s safety for
          legal handling.
        </p>
        {openReports.length === 0 && <p className="text-sm text-zinc-600">No open reports.</p>}
        <ul className={card}>
          {openReports.map((r) => (
            <li key={r.id} className="space-y-2 p-4 text-sm">
              <p>
                <span className="font-medium">#{r.id}</span> · {formatKst(r.created_at)} · from {nameOf.get(r.reporter_id) ?? "?"} ·{" "}
                <ReportTarget r={r} nameOf={nameOf} />
              </p>
              <p className="whitespace-pre-wrap">“{r.reason}”</p>
              <form action={resolveReport} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={r.id} />
                <select name="outcome" required className={small} defaultValue="">
                  <option value="" disabled>
                    Outcome…
                  </option>
                  {OUTCOMES.map(([value, text]) => (
                    <option key={value} value={value}>
                      {text}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1">
                  <input type="checkbox" name="escalated" /> Escalate (legal)
                </label>
                <input name="note" placeholder="Note for the record" className={`${small} w-64`} />
                <button className={button}>Record outcome</button>
              </form>
            </li>
          ))}
        </ul>
        {doneReports.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-zinc-600">Recently resolved ({doneReports.length})</summary>
            <ul className={`${card} mt-2`}>
              {doneReports.map((r) => (
                <li key={r.id} className="p-3">
                  #{r.id} · {r.target_type} · {OUTCOMES.find(([v]) => v === r.outcome)?.[1]}
                  {r.escalated && " · escalated"} {r.admin_note && `· ${r.admin_note}`}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section id="people" className="space-y-3">
        <h2 className="text-lg font-semibold">People ({people.length})</h2>
        <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-xs text-zinc-600">
              <tr>
                <th className="p-3">Name / email</th>
                <th className="p-3">Role</th>
                <th className="p-3">Credits</th>
                <th className="p-3">Account</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {people.map((u) => (
                <tr key={u.id} className={u.suspended ? "bg-red-50" : ""}>
                  <td className="p-3">
                    <div className="font-medium">{u.display_name || "—"}</div>
                    <div className="text-xs text-zinc-500">{u.email}</div>
                    <div className="text-xs text-zinc-500">
                      {u.role === "instructor"
                        ? u.instrument_ids.map((x) => instrumentName.get(x)).join(", ") || "No instruments set"
                        : u.role === "student"
                          ? (MUSICIAN_TYPES.find(([v]) => v === u.musician_type)?.[1] ?? "")
                          : ""}
                    </div>
                    {u.role === "student" && (
                      <form action={setMinor} className="mt-1 flex items-center gap-2 text-xs">
                        <input type="hidden" name="user_id" value={u.id} />
                        <input type="hidden" name="minor" value={String(!minors.has(u.id))} />
                        {minors.has(u.id) && <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900">under 18</span>}
                        <button className="text-zinc-500 underline">{minors.has(u.id) ? "Mark 18 or older" : "Mark under 18"}</button>
                      </form>
                    )}
                  </td>
                  <td className="p-3">
                    {u.id === profile.id ? (
                      <span>
                        <span className="capitalize">{u.role}</span> (you)
                      </span>
                    ) : (
                      <form action={setRole} className="flex items-center gap-2">
                        <input type="hidden" name="user_id" value={u.id} />
                        <select name="role" defaultValue={u.role} className={small}>
                          <option value="student">Student</option>
                          <option value="instructor">Teacher</option>
                          <option value="parent">Parent</option>
                          <option value="admin">Admin</option>
                        </select>
                        <button className={button}>Save</button>
                      </form>
                    )}
                  </td>
                  <td className="p-3">
                    {u.role === "student" ? (
                      <form action={changeCredits} className="flex flex-wrap items-center gap-2">
                        <span className="w-28 font-medium">
                          {u.credits.toLocaleString("en-US")} <span className="text-xs font-normal text-zinc-500">({formatWon(u.credits * WON_PER_TOKEN)})</span>
                        </span>
                        <input type="hidden" name="user_id" value={u.id} />
                        <input name="amount" type="number" defaultValue={300} min={-20000} max={20000} step={1} className={`${small} w-24`} />
                        <input name="note" placeholder="note (optional)" className={`${small} w-36`} />
                        <button className={button}>Add</button>
                      </form>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                  <td className="p-3">
                    {u.id !== profile.id && (
                      <form action={setSuspended}>
                        <input type="hidden" name="user_id" value={u.id} />
                        <input type="hidden" name="suspended" value={String(!u.suspended)} />
                        <button className={`text-xs underline ${u.suspended ? "text-emerald-800" : "text-red-700"}`}>
                          {u.suspended ? "Suspended · restore" : "Suspend"}
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">
          Tokens: 1 token = ₩100, so 300 tokens pays for a ₩30,000 critique. Use a negative number to remove tokens. Teachers must set their instruments on their account page before
          students can choose them.
        </p>
      </section>

      <section id="matches" className="space-y-3">
        <h2 className="text-lg font-semibold">Matches: &ldquo;continue with this teacher&rdquo;</h2>
        {((matches.data ?? []) as MatchRow[]).length === 0 ? (
          <p className="text-sm text-zinc-600">None yet.</p>
        ) : (
          <ul className={card}>
            {((matches.data ?? []) as MatchRow[]).map((m) => (
              <li key={m.id} className="p-3 text-sm">
                {m.student_name ?? "Student"} → {m.instructor_name ?? "Teacher"} · {m.mode === "outside" ? "outside the app" : "in-app chat"} · {formatKst(m.created_at)}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="log" className="space-y-3">
        <h2 className="text-lg font-semibold">Admin log (latest 30)</h2>
        <ul className={card}>
          {(log.data ?? []).map((l) => (
            <li key={l.id} className="p-3 font-mono text-xs">
              {formatKst(l.created_at)} · {nameOf.get(l.admin_id ?? "") ?? "?"} · {l.action} · {l.target}
              {l.detail ? ` · ${JSON.stringify(l.detail)}` : ""}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function ReportTarget({ r, nameOf }: { r: Report; nameOf: Map<string, string> }) {
  switch (r.target_type) {
    case "instructor":
      return (
        <Link href={`/teachers/${r.target_id}`} className="underline">
          teacher: {nameOf.get(r.target_id) ?? r.target_id}
        </Link>
      );
    case "library_video":
      return (
        <Link href={`/library/${r.target_id}`} className="underline">
          library video
        </Link>
      );
    case "critique":
      return (
        <Link href={`/critiques/${r.target_id}/studio`} className="underline">
          critique
        </Link>
      );
    case "student":
      return (
        <Link href={`/critiques/${r.target_id}/studio`} className="underline">
          student on a request
        </Link>
      );
    case "message":
      return <ReportedMessage id={r.target_id} nameOf={nameOf} />;
  }
}

// Admins can read a chat message only once it has been reported.
async function ReportedMessage({ id, nameOf }: { id: string; nameOf: Map<string, string> }) {
  const supabase = await createClient();
  const { data: m } = await supabase.from("messages").select("sender_id, kind, body, created_at").eq("id", id).maybeSingle();
  if (!m) return <span>chat message (removed)</span>;
  return (
    <span>
      chat message from {nameOf.get(m.sender_id) ?? "?"}: {m.kind === "text" ? <q>{m.body}</q> : `(${m.kind})`}
    </span>
  );
}
