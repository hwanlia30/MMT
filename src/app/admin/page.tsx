import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { STATUS_LABELS, dueIn, focusLabel, formatDuration, formatKst, isOverdue } from "@/lib/critiques";
import { REQUEST_SELECT, pieceLabel, type RequestRow } from "@/lib/requests";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { assignRequest, changeCredits, setRole } from "./actions";

type UserRow = {
  id: string;
  email: string;
  display_name: string | null;
  role: "student" | "instructor" | "admin";
  credits: number;
};

const small = "rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm";
const button = "rounded-md bg-zinc-900 px-3 py-1 text-sm font-medium text-white hover:bg-zinc-700";

export default function AdminPage() {
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">Pilot console</h1>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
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
  const [{ data: requests, error }, { data: userData }] = await Promise.all([
    supabase
      .from("critique_requests")
      .select(REQUEST_SELECT)
      .in("status", ["unassigned", "assigned", "in_progress"])
      .order("created_at")
      .returns<RequestRow[]>(),
    supabase.rpc("admin_list_users"),
  ]);
  const users = (userData ?? []) as UserRow[];
  if (error) return <p className="text-sm text-red-700">Could not load requests: {error.message}</p>;

  const instructors = users.filter((u) => u.role === "instructor");
  // Unassigned first, then by deadline.
  const queue = [...(requests ?? [])].sort(
    (a, b) =>
      Number(b.status === "unassigned") - Number(a.status === "unassigned") ||
      (a.due_at ?? "").localeCompare(b.due_at ?? ""),
  );

  return (
    <>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Open requests ({queue.length})</h2>
        {queue.length === 0 && <p className="text-sm text-zinc-600">Nothing waiting.</p>}
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
          {queue.map((r) => (
            <li key={r.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">
                  {r.submissions.student?.display_name || "Student"} · {pieceLabel(r.submissions)}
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
                {r.submissions.instruments.name} · {r.submissions.focus_tags.map(focusLabel).join(", ")} ·{" "}
                {formatDuration(r.submissions.duration_seconds)} · submitted {formatKst(r.created_at)}
                {r.instructor?.display_name && ` · ${r.instructor.display_name}`}
              </p>
              {r.status !== "in_progress" && (
                <form action={assignRequest} className="flex items-center gap-2">
                  <input type="hidden" name="request_id" value={r.id} />
                  <select name="instructor_id" required className={small} defaultValue="">
                    <option value="" disabled>
                      {r.status === "unassigned" ? "Assign to…" : "Reassign to…"}
                    </option>
                    {instructors.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.display_name || i.email}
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

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">People ({users.length})</h2>
        <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-xs text-zinc-600">
              <tr>
                <th className="p-3">Name / email</th>
                <th className="p-3">Role</th>
                <th className="p-3">Credits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3">
                    <div className="font-medium">{u.display_name || "—"}</div>
                    <div className="text-xs text-zinc-500">{u.email}</div>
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
                          <option value="instructor">Instructor</option>
                          <option value="admin">Admin</option>
                        </select>
                        <button className={button}>Save</button>
                      </form>
                    )}
                  </td>
                  <td className="p-3">
                    {u.role === "student" ? (
                      <form action={changeCredits} className="flex flex-wrap items-center gap-2">
                        <span className="w-6 font-medium">{u.credits}</span>
                        <input type="hidden" name="user_id" value={u.id} />
                        <input
                          name="amount"
                          type="number"
                          defaultValue={3}
                          min={-50}
                          max={50}
                          className={`${small} w-16`}
                        />
                        <input name="note" placeholder="note (optional)" className={`${small} w-36`} />
                        <button className={button}>Add</button>
                      </form>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-500">
          Use a negative number to remove credits. New people sign up on the login page (or are
          invited from the Supabase dashboard) and start as students.
        </p>
      </section>
    </>
  );
}
