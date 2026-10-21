import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { FOCUS_AREAS, STATUS_LABELS, formatDuration } from "@/lib/critiques";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

type Request = {
  id: string;
  status: string;
  focus_areas: string[];
  target_school: string | null;
  audition_date: string | null;
  duration_seconds: number;
  credits_charged: number;
  created_at: string;
  pieces: { title: string; composers: { name: string } };
  movements: { number: number; title: string } | null;
};

export default function CritiquesPage({ searchParams }: PageProps<"/critiques">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">My critiques</h1>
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
  const { submitted } = await searchParams;

  const supabase = await createClient();
  const [{ data: balance }, { data: requests, error }] = await Promise.all([
    supabase.rpc("credit_balance"),
    supabase
      .from("critique_requests")
      .select(
        "id, status, focus_areas, target_school, audition_date, duration_seconds, credits_charged, created_at, pieces(title, composers(name)), movements(number, title)",
      )
      .order("created_at", { ascending: false })
      .returns<Request[]>(),
  ]);

  const focusLabel = (v: string) => FOCUS_AREAS.find(([value]) => value === v)?.[1] ?? v;

  return (
    <div className="space-y-6">
      {submitted && (
        <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">
          Your performance was submitted. Its status below will change when an instructor picks
          it up.
        </p>
      )}

      {profile.role === "student" && (
        <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white p-4">
          <span className="text-sm">
            Credits remaining: <strong>{balance ?? 0}</strong>
          </span>
          <Link
            href="/critiques/new"
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
          >
            Request a critique
          </Link>
        </div>
      )}

      {error && <p className="text-sm text-red-700">Could not load critiques: {error.message}</p>}

      {requests?.length === 0 && (
        <p className="text-sm text-zinc-600">
          {profile.role === "student"
            ? "You haven't submitted any performances yet."
            : "No critiques are assigned to you yet."}
        </p>
      )}

      <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
        {requests?.map((r) => (
          <li key={r.id} className="space-y-1 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-medium">
                {r.pieces.composers.name}: {r.pieces.title}
                {r.movements && (
                  <span className="text-zinc-600">
                    {" "}
                    · {r.movements.number}. {r.movements.title}
                  </span>
                )}
              </span>
              <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs">
                {STATUS_LABELS[r.status] ?? r.status}
              </span>
            </div>
            <p className="text-sm text-zinc-600">
              Focus: {r.focus_areas.map(focusLabel).join(", ")} ·{" "}
              {formatDuration(r.duration_seconds)} · {r.credits_charged} credit
              {r.credits_charged > 1 ? "s" : ""}
            </p>
            <p className="text-xs text-zinc-500">
              Submitted {new Date(r.created_at).toLocaleDateString("ko-KR")}
              {r.target_school && ` · ${r.target_school}`}
              {r.audition_date && ` · audition ${r.audition_date}`}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
