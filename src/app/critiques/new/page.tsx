import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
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
  const [{ data: balance }, { data: pieces }] = await Promise.all([
    supabase.rpc("credit_balance"),
    supabase
      .from("pieces")
      .select(
        "id, title, catalog_number, composers(name), instruments(name), movements(id, number, title)",
      )
      .order("title")
      .returns<
        {
          id: number;
          title: string;
          catalog_number: string | null;
          composers: { name: string };
          instruments: { name: string };
          movements: { id: number; number: number; title: string }[];
        }[]
      >(),
  ]);

  const options: PieceOption[] = (pieces ?? [])
    .map((p) => ({
      id: p.id,
      label: `${p.composers.name}: ${p.title}${p.catalog_number ? `, ${p.catalog_number}` : ""}`,
      instrument: p.instruments.name,
      movements: [...p.movements].sort((a, b) => a.number - b.number),
    }))
    .sort((a, b) => a.instrument.localeCompare(b.instrument) || a.label.localeCompare(b.label));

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

  return <SubmissionForm pieces={options} balance={balance ?? 0} userId={profile.id} />;
}
