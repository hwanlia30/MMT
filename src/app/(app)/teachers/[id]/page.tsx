import Link from "next/link";
import { Suspense } from "react";
import { ReportButton } from "@/components/ReportButton";
import { SetupNotice } from "@/components/SetupNotice";
import { PriceList } from "@/components/pricing/PriceList";
import { TeacherFacts } from "@/components/teacher/TeacherFacts";
import type { TeacherStats } from "@/lib/profile";
import { formatDuration } from "@/lib/critiques";
import { KEEP_LEARNING_CRITIQUES } from "@/lib/pricing";
import { LIBRARY_SELECT, libraryPieceLabel, type LibraryVideo } from "@/lib/library";
import { busyUntil, formatDay, formatRange, todayKst, upcoming, type BusyRange } from "@/lib/busy";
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
  const today = todayKst(); // after createClient, which marks request-time work
  const [{ teachers }, { data: videos }, { data: busyRows }, { data: statRows }, { data: links }] = await Promise.all([
    loadTeachers(supabase, id),
    supabase
      .from("library_videos")
      .select(LIBRARY_SELECT)
      .eq("instructor_id", id)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .returns<LibraryVideo[]>(),
    supabase
      .from("instructor_busy_dates")
      .select("id, starts_on, ends_on, note")
      .eq("instructor_id", id)
      .gte("ends_on", today)
      .returns<BusyRange[]>(),
    supabase.rpc("teacher_stats", { p_instructor_id: id }),
    supabase.from("teacher_links").select("id, title, url").eq("instructor_id", id).order("created_at"),
  ]);
  const stats = ((statRows ?? []) as TeacherStats[])[0] ?? null;
  const t = teachers[0];
  const busy = upcoming(busyRows ?? [], today);
  const until = busyUntil(busy, today);
  if (!t) {
    return (
      <p className="text-sm text-zinc-600">
        This teacher isn&apos;t available.{" "}
        <Link href="/teachers" className="underline">
          All musicians
        </Link>
      </p>
    );
  }

  const name = t.display_name ?? "Teacher";
  const requestHref = `/critiques/new?instructor=${t.id}${t.instrument_ids[0] ? `&instrument=${t.instrument_ids[0]}` : ""}`;

  return (
    <>
      <Link href="/teachers" className="text-sm text-zinc-600 hover:underline">
        ← Musicians
      </Link>
      <div className="flex flex-col gap-5 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-zinc-900 text-3xl font-bold text-amber-300">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <div className="flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-extrabold tracking-tight">{name}</h1>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${until ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900"}`}>
              {until ? `Busy until ${formatDay(until)}` : "Taking critiques now"}
            </span>
          </div>
          <p className="text-sm text-zinc-600">
            {t.instrumentNames.join(", ") || "Instruments not set yet"} · {ratingText(t.rating)} ·{" "}
            {(videos ?? []).length} performance{(videos ?? []).length === 1 ? "" : "s"}
          </p>
        </div>
        {profile?.role === "student" && t.prices && (
          <div className="space-y-1 text-center">
            <Link
              href={requestHref}
              className="btn-press inline-block rounded-md bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700"
            >
              Request a critique
            </Link>
            <p className="max-w-56 text-xs text-zinc-500">
              Like their critique? Keep learning with {name} for {KEEP_LEARNING_CRITIQUES} critiques&apos; price.
            </p>
          </div>
        )}
      </div>

      <TeacherFacts
        name={name}
        joinedAt={t.created_at}
        stats={stats}
        education={t.education}
        teachingYears={t.teaching_years}
        ensembles={t.ensembles}
        languages={t.languages}
        links={links ?? []}
      />

      <section className="space-y-2">
        <h2 className="text-lg font-bold">Prices</h2>
        <PriceList prices={t.prices} />
        <p className="text-xs text-zinc-500">The price is chosen from your recording&apos;s length. 1 token = ₩100.</p>
      </section>

      {busy.length > 0 && (
        <section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-5">
          <h2 className="text-lg font-bold">Upcoming busy dates</h2>
          <p className="text-xs text-zinc-500">{name} can&apos;t take new critiques on these days.</p>
          <ul className="space-y-1 text-sm text-zinc-800">
            {busy.map((r) => (
              <li key={r.id}>
                {formatRange(r)}
                {r.note && <span className="text-zinc-600"> · {r.note}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Performances</h2>
        {(videos ?? []).length === 0 ? (
          <p className="text-sm text-zinc-600">No performances yet.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {(videos ?? []).map((v) => (
              <li key={v.id} className="rounded-lg border border-zinc-200 bg-white">
                <Link href={`/library/${v.id}`} className="flex gap-3 p-3 hover:bg-zinc-50">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-md bg-zinc-900 text-amber-300">▶</span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{v.title}</span>
                    <span className="block truncate text-sm text-zinc-600">
                      {libraryPieceLabel(v)} · {formatDuration(v.duration_seconds)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="space-y-2 rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-lg font-bold">How {name} teaches</h2>
        <p className="text-xs text-zinc-500">A sample critique, to show how this teacher gives feedback.</p>
        <p className="whitespace-pre-wrap text-sm text-zinc-800">{t.sample_critique || "Not added yet."}</p>
      </section>
      <section className="space-y-2 rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-lg font-bold">Background</h2>
        <p className="whitespace-pre-wrap text-sm text-zinc-800">{t.background || "Not added yet."}</p>
      </section>
      {profile && profile.id !== t.id && <ReportButton target="instructor" id={t.id} label="Report this teacher" />}
    </>
  );
}
