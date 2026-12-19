import Link from "next/link";
import { Suspense } from "react";
import { ReportButton } from "@/components/ReportButton";
import { SetupNotice } from "@/components/SetupNotice";
import { formatDuration } from "@/lib/critiques";
import { LIBRARY_SELECT, libraryPieceLabel, type LibraryVideo } from "@/lib/library";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { loadTeachers, ratingText } from "@/lib/teachers";

export default function TeacherPage({ params }: PageProps<"/teachers/[id]">) {
  return (
    <div className="space-y-6">
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
          <Teacher params={params} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Teacher({ params }: Pick<PageProps<"/teachers/[id]">, "params">) {
  const { id } = await params;
  const { profile } = await getCurrentUser();
  const supabase = await createClient();
  const [{ teachers }, { data: videos }] = await Promise.all([
    loadTeachers(supabase, id),
    supabase
      .from("library_videos")
      .select(LIBRARY_SELECT)
      .eq("instructor_id", id)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .returns<LibraryVideo[]>(),
  ]);
  const t = teachers[0];
  if (!t) {
    return (
      <p className="text-sm text-zinc-600">
        This teacher isn&apos;t available.{" "}
        <Link href="/teachers" className="underline">
          All teachers
        </Link>
      </p>
    );
  }

  return (
    <>
      <div className="space-y-1">
        <Link href="/teachers" className="text-sm text-zinc-600 hover:underline">
          ← Teachers
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{t.display_name ?? "Teacher"}</h1>
        <p className="text-sm text-zinc-600">
          {t.instrumentNames.join(", ") || "Instruments not set yet"} · {ratingText(t.rating)}
        </p>
      </div>
      {(!profile || profile.role === "student") && (
        <Link
          href={`/critiques/new?instructor=${t.id}${t.instrument_ids[0] ? `&instrument=${t.instrument_ids[0]}` : ""}`}
          className="inline-block rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Request a critique from {t.display_name ?? "this teacher"}
        </Link>
      )}
      <section className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4">
        <h2 className="font-semibold">Background</h2>
        <p className="whitespace-pre-wrap text-sm text-zinc-800">{t.background || "Not added yet."}</p>
      </section>
      <section className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4">
        <h2 className="font-semibold">Sample critique</h2>
        <p className="text-xs text-zinc-500">An example of how this teacher writes feedback.</p>
        <p className="whitespace-pre-wrap text-sm text-zinc-800">{t.sample_critique || "Not added yet."}</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">In the library</h2>
        {(videos ?? []).length === 0 ? (
          <p className="text-sm text-zinc-600">No performances yet.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {(videos ?? []).map((v) => (
              <li key={v.id} className="rounded-lg border border-zinc-200 bg-white">
                <Link href={`/library/${v.id}`} className="block p-3 hover:bg-zinc-50">
                  <span className="font-medium">{v.title}</span>
                  <span className="block text-sm text-zinc-600">
                    {libraryPieceLabel(v)} · {formatDuration(v.duration_seconds)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {profile && profile.id !== t.id && <ReportButton target="instructor" id={t.id} label="Report this teacher" />}
    </>
  );
}
