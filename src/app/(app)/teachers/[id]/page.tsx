import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { Suspense } from "react";
import { ReportButton } from "@/components/ReportButton";
import { SetupNotice } from "@/components/SetupNotice";
import { MachineText } from "@/components/MachineText";
import { PriceList } from "@/components/pricing/PriceList";
import { getFx } from "@/lib/currency-server";
import { translateTexts } from "@/lib/machine-translate";
import { TeacherFacts } from "@/components/teacher/TeacherFacts";
import { VerifiedBadge } from "@/components/teacher/VerifiedBadge";
import { ruleMet } from "@/lib/verification";
import type { TeacherStats } from "@/lib/profile";
import { formatDuration } from "@/lib/critiques";
import { KEEP_LEARNING_CRITIQUES } from "@/lib/pricing";
import { LIBRARY_SELECT, libraryPieceLabel, type LibraryVideo } from "@/lib/library";
import { busyUntil, formatDay, formatRange, todayKst, upcoming, type BusyRange } from "@/lib/busy";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { loadTeachers, ratingText } from "@/lib/teachers";

export default async function TeacherPage({ params }: PageProps<"/teachers/[id]">) {
  const t = await getT();
  return (
    <div className="space-y-6">
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading…")}</p>}>
          <Teacher params={params} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Teacher({ params }: Pick<PageProps<"/teachers/[id]">, "params">) {
  const t = await getT();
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
  // The teacher's own words in the reader's language (DeepL), and prices in
  // the reader's currency.
  const [translations, fx] = await Promise.all([
    translateTexts(teachers[0] ? [teachers[0].background, teachers[0].sample_critique, teachers[0].ensembles] : [], t.locale),
    getFx(),
  ]);
  const tc = teachers[0];
  const busy = upcoming(busyRows ?? [], today);
  const until = busyUntil(busy, today);
  if (!tc) {
    return (
      <p className="text-sm text-zinc-600">
        {t("This teacher isn't available.")}{" "}
        <Link href="/teachers" className="underline">
          {t("All musicians")}
        </Link>
      </p>
    );
  }

  const name = tc.display_name ?? t("Teacher");
  const requestHref = `/critiques/new?instructor=${tc.id}${tc.instrument_ids[0] ? `&instrument=${tc.instrument_ids[0]}` : ""}`;

  return (
    <>
      <Link href="/teachers" className="text-sm text-zinc-600 hover:underline">
        ← {t("Musicians")}
      </Link>
      <div className="flex flex-col gap-5 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-zinc-900 text-3xl font-bold text-amber-300">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <div className="flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-extrabold tracking-tight">{name}</h1>
            <VerifiedBadge badge={tc.badge} size="md" />
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${until ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900"}`}>
              {until ? t("Busy until {day}", { day: formatDay(until, t.locale) }) : t("Taking critiques now")}
            </span>
          </div>
          <p className="text-sm text-zinc-600">
            {tc.instrumentNames.map((n) => t(n)).join(", ") || t("Instruments not set yet")} · {ratingText(tc.rating, t)} ·{" "}
            {t((videos ?? []).length === 1 ? "{n} performance" : "{n} performances", { n: (videos ?? []).length })}
          </p>
          {tc.badge && (
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-medium text-sky-900">
              <span>✓ {ruleMet(tc.badge.rule, t)}</span>
              <span>✓ {t("Identity checked")}</span>
              {tc.badge.child_safety_checked && <span>✓ {t("Child-safety checked")}</span>}
            </p>
          )}
        </div>
        {profile?.role === "student" && tc.prices && (
          <div className="space-y-1 text-center">
            <Link
              href={requestHref}
              className="btn-press inline-block rounded-md bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700"
            >
              {t("Request a critique")}
            </Link>
            <p className="max-w-56 text-xs text-zinc-500">
              {t("Like their critique? Keep learning with {name} for {n} critiques' price.", { name, n: KEEP_LEARNING_CRITIQUES })}
            </p>
          </div>
        )}
      </div>

      <TeacherFacts
        name={name}
        joinedAt={tc.created_at}
        stats={stats}
        education={tc.education}
        teachingYears={tc.teaching_years}
        ensembles={tc.ensembles}
        ensemblesTranslated={tc.ensembles ? translations[tc.ensembles] : undefined}
        languages={tc.languages}
        links={links ?? []}
      />

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{t("Prices")}</h2>
        <PriceList prices={tc.prices} fx={fx} />
        <p className="text-xs text-zinc-500">{t("The price is chosen from your recording's length. 1 token = ₩100.")}</p>
      </section>

      {busy.length > 0 && (
        <section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-5">
          <h2 className="text-lg font-bold">{t("Upcoming busy dates")}</h2>
          <p className="text-xs text-zinc-500">{t("{name} can't take new critiques on these days.", { name })}</p>
          <ul className="space-y-1 text-sm text-zinc-800">
            {busy.map((r) => (
              <li key={r.id}>
                {formatRange(r, t.locale)}
                {r.note && <span className="text-zinc-600"> · {r.note}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t("Performances")}</h2>
        {(videos ?? []).length === 0 ? (
          <p className="text-sm text-zinc-600">{t("No performances yet.")}</p>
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
        <h2 className="text-lg font-bold">{t("How {name} teaches", { name })}</h2>
        <p className="text-xs text-zinc-500">{t("A sample critique, to show how this teacher gives feedback.")}</p>
        {tc.sample_critique ? (
          <MachineText text={tc.sample_critique} translated={translations[tc.sample_critique]} className="whitespace-pre-wrap text-sm text-zinc-800" />
        ) : (
          <p className="text-sm text-zinc-500">{t("Not added yet.")}</p>
        )}
      </section>
      <section className="space-y-2 rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-lg font-bold">{t("Background")}</h2>
        {tc.background ? (
          <MachineText text={tc.background} translated={translations[tc.background]} className="whitespace-pre-wrap text-sm text-zinc-800" />
        ) : (
          <p className="text-sm text-zinc-500">{t("Not added yet.")}</p>
        )}
      </section>
      {profile && profile.id !== tc.id && <ReportButton target="instructor" id={tc.id} label={t("Report this teacher")} />}
    </>
  );
}
