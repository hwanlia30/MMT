import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { loadComposerNames } from "@/lib/pieces";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { LibraryUploadForm } from "./LibraryUploadForm";

export default function NewLibraryVideoPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Add a performance to the library</h1>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
          <NewVideo />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function NewVideo() {
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");
  if (profile.role !== "instructor") return <p className="text-sm text-zinc-600">Only teachers can add library videos.</p>;
  const supabase = await createClient();
  const [{ data: instruments }, composers] = await Promise.all([
    supabase.from("instruments").select("id, name").order("id"),
    loadComposerNames(supabase),
  ]);
  return <LibraryUploadForm instruments={instruments ?? []} composers={composers} userId={profile.id} />;
}
