import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { PRIVACY_VERSION } from "@/lib/critiques";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { SubmissionForm, type PieceOption } from "./SubmissionForm";

export default function NewCritiquePage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Request a critique</h1>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
          <NewCritique />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function NewCritique() {
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");
  if (profile.role !== "student") {
    return <p className="text-sm text-zinc-600">Only student accounts can request critiques.</p>;
  }

  const supabase = await createClient();
  const [{ data: balance }, { data: instruments }, { data: pieces }, { data: instructors }, { count: consents }] =
    await Promise.all([
      supabase.rpc("credit_balance"),
      supabase.from("instruments").select("id, name").order("id"),
      supabase
        .from("pieces")
        .select("id, title, catalog_number, instrument_id, composers(name), movements(id, number, title)")
        .returns<
          {
            id: number;
            title: string;
            catalog_number: string | null;
            instrument_id: number;
            composers: { name: string };
            movements: { id: number; number: number; title: string }[];
          }[]
        >(),
      supabase.from("profiles").select("id, display_name").eq("role", "instructor").order("display_name"),
      supabase
        .from("privacy_consents")
        .select("id", { count: "exact", head: true })
        .eq("user_id", profile.id)
        .eq("version", PRIVACY_VERSION),
    ]);

  if ((balance ?? 0) < 1) {
    return (
      <div className="rounded-lg border border-zinc-200 bg-white p-6 text-sm">
        <p className="font-medium">You have no critique credits.</p>
        <p className="mt-1 text-zinc-600">
          During the pilot, credits are added by the VirtuosoConnect team.{" "}
          <Link href="/critiques" className="underline">
            Back to my critiques
          </Link>
        </p>
      </div>
    );
  }

  const pieceOptions: PieceOption[] = (pieces ?? [])
    .map((p) => ({
      id: p.id,
      label: `${p.composers.name}: ${p.title}${p.catalog_number ? `, ${p.catalog_number}` : ""}`,
      instrumentId: p.instrument_id,
      movements: [...p.movements].sort((a, b) => a.number - b.number),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return (
    <SubmissionForm
      instruments={instruments ?? []}
      pieces={pieceOptions}
      instructors={(instructors ?? []).map((i) => ({ id: i.id, name: i.display_name || "Instructor" }))}
      balance={balance ?? 0}
      userId={profile.id}
      hasConsent={(consents ?? 0) > 0}
    />
  );
}
