import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { PRIVACY_VERSION } from "@/lib/critiques";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { loadPieceOptions } from "@/lib/pieces";
import { SubmissionForm } from "./SubmissionForm";

export default function NewCritiquePage({ searchParams }: PageProps<"/critiques/new">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Request a critique</h1>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
          <NewCritique searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function NewCritique({ searchParams }: Pick<PageProps<"/critiques/new">, "searchParams">) {
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");
  if (profile.role !== "student") {
    return <p className="text-sm text-zinc-600">Only student accounts can request critiques.</p>;
  }
  const params = await searchParams;

  const supabase = await createClient();
  const [balance, instruments, pieceOptions, instructors, ratings, consents, trials] = await Promise.all([
    supabase.rpc("credit_balance"),
    supabase.from("instruments").select("id, name").order("id"),
    loadPieceOptions(supabase),
    supabase
      .from("profiles")
      .select("id, display_name, instrument_ids")
      .eq("role", "instructor")
      .eq("suspended", false)
      .order("display_name"),
    supabase.rpc("instructor_ratings"),
    supabase
      .from("privacy_consents")
      .select("id", { count: "exact", head: true })
      .eq("user_id", profile.id)
      .eq("version", PRIVACY_VERSION),
    // A trial counts as used while any of its requests is still active.
    supabase
      .from("critique_requests")
      .select("id, submissions!inner(kind)", { count: "exact", head: true })
      .eq("submissions.kind", "trial")
      .neq("status", "cancelled"),
  ]);

  const credits = balance.data ?? 0;
  const trialAvailable = (trials.count ?? 0) === 0;
  if (credits < 1 && !trialAvailable) {
    return (
      <div className="rounded-lg border border-zinc-200 bg-white p-6 text-sm">
        <p className="font-medium">You have no critique credits.</p>
        <p className="mt-1 text-zinc-600">
          During the pilot, learner-plan credits are added by the VirtuosoConnect team.{" "}
          <Link href="/critiques" className="underline">
            Back to my critiques
          </Link>
        </p>
      </div>
    );
  }

  const ratingOf = new Map(
    ((ratings.data ?? []) as { instructor_id: string; average: number | null; ratings: number }[]).map((r) => [
      r.instructor_id,
      r.ratings ? `${r.average} (${r.ratings})` : null,
    ]),
  );
  // Arriving from a library video: instrument, piece and teacher are filled in.
  const pieceId = one(params.piece);
  const prefillPiece = pieceOptions.find((p) => String(p.id) === pieceId);

  return (
    <SubmissionForm
      instruments={instruments.data ?? []}
      pieces={pieceOptions}
      instructors={(instructors.data ?? []).map((i) => ({
        id: i.id,
        name: i.display_name || "Teacher",
        instrumentIds: i.instrument_ids ?? [],
        rating: ratingOf.get(i.id) ?? null,
      }))}
      balance={credits}
      trialAvailable={trialAvailable}
      hasConsent={(consents.count ?? 0) > 0}
      initial={{
        instrumentId: one(params.instrument) ?? (prefillPiece ? String(prefillPiece.instrumentId) : undefined),
        pieceId: prefillPiece ? String(prefillPiece.id) : undefined,
        instructorId: one(params.instructor),
      }}
    />
  );
}
