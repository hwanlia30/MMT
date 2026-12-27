import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { LIBRARY_SELECT, libraryPieceLabel, type LibraryVideo } from "@/lib/library";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { PriceList } from "@/components/pricing/PriceList";
import { getFx } from "@/lib/currency-server";
import { translateTexts } from "@/lib/machine-translate";
import { CRITIQUE_LANGUAGES, joinedText } from "@/lib/profile";
import { PRICE_TIERS, formatWon, priceFor, type LengthMinutes } from "@/lib/pricing";
import { Won } from "@/components/pricing/Won";
import { busyUntil, formatDay, todayKst, type BusyRange } from "@/lib/busy";
import { loadTeachers, newTeachers, ratingText } from "@/lib/teachers";
import { VerifiedBadge } from "@/components/teacher/VerifiedBadge";

const select = "rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm";
const chip = (on: boolean) =>
  `rounded-full border px-4 py-1.5 ${on ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white hover:border-zinc-900"}`;

export default async function MusiciansPage({ searchParams }: PageProps<"/teachers">) {
  const t = await getT();
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-extrabold tracking-tight">{t("Musicians")}</h1>
        <p className="text-sm text-zinc-600">
          {t("Choose your instrument and look through each teacher's portfolio: how they play, how they teach, and what students say. Looking is free.")}
        </p>
      </div>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading…")}</p>}>
          <Musicians searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Musicians({ searchParams }: Pick<PageProps<"/teachers">, "searchParams">) {
  const t = await getT();
  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const filters = {
    instrument: one("instrument"),
    length: (PRICE_TIERS.find((x) => String(x.minutes) === one("length"))?.minutes ?? 10) as LengthMinutes,
    min: Number(one("min")) || 0,
    max: Number(one("max")) || 0,
    language: CRITIQUE_LANGUAGES.some(([c]) => c === one("language")) ? one("language") : "",
    available: one("available") === "1",
    verified: one("verified") === "1",
  };
  const instrument = filters.instrument || undefined;
  const verifiedOnly = filters.verified;
  const supabase = await createClient();
  const [{ teachers, instruments }, { data: videos }, fx, { data: busyRows }] = await Promise.all([
    loadTeachers(supabase),
    supabase
      .from("library_videos")
      .select(LIBRARY_SELECT)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .returns<LibraryVideo[]>(),
    getFx(),
    supabase.from("instructor_busy_dates").select("id, instructor_id, starts_on, ends_on, note").gte("ends_on", todayKst()),
  ]);

  // Each teacher's performances, newest first.
  const videosOf = new Map<string, LibraryVideo[]>();
  for (const v of videos ?? []) {
    if (!v.instructor) continue;
    videosOf.set(v.instructor.id, [...(videosOf.get(v.instructor.id) ?? []), v]);
  }
  const busyOf = new Map<string, BusyRange[]>();
  for (const r of busyRows ?? []) busyOf.set(r.instructor_id, [...(busyOf.get(r.instructor_id) ?? []), r]);
  const priced = filters.min > 0 || filters.max > 0;
  const shown = teachers.filter((tc) => {
    if (instrument && !tc.instrument_ids.includes(Number(instrument))) return false;
    if (verifiedOnly && !tc.badge) return false;
    if (filters.language && !tc.languages.includes(filters.language)) return false;
    if (filters.available && busyUntil(busyOf.get(tc.id) ?? [])) return false;
    if (priced) {
      if (!tc.prices) return false;
      const won = priceFor(tc.prices, filters.length);
      if (filters.min && won < filters.min) return false;
      if (filters.max && won > filters.max) return false;
    }
    return true;
  });
  const filtering = verifiedOnly || priced || !!filters.language || filters.available;
  // Near the top: 1–2 unverified teachers, so new teachers get seen. Only when
  // the list has verified teachers to put them ahead of.
  const fresh = !filtering && shown.some((tc) => tc.badge) ? newTeachers(shown) : [];
  const translations = await translateTexts(shown.map((tc) => tc.background), t.locale);
  const instrumentName = instruments.find((i) => String(i.id) === instrument)?.name;
  // Instrument links keep the other filters.
  const href = (next: string) => {
    const q = new URLSearchParams(Object.entries(params).filter(([k, v]) => k !== "instrument" && typeof v === "string") as [string, string][]);
    if (next) q.set("instrument", next);
    return q.size ? `/teachers?${q}` : "/teachers";
  };
  const steps = Array.from({ length: 11 }, (_, i) => 10_000 + i * 5_000);

  const card = (tc: (typeof teachers)[number]) => {
    const mine = videosOf.get(tc.id) ?? [];
    const name = tc.display_name ?? t("Teacher");
    return (
      <Link
        href={`/teachers/${tc.id}`}
        className="flex h-full flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-900 hover:shadow-md"
      >
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-zinc-900 text-lg font-bold text-amber-300">
            {name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{name}</span>
              <VerifiedBadge badge={tc.badge} />
            </span>
            <span className="block text-sm text-zinc-600">
              {tc.instrumentNames.map((n) => t(n)).join(", ") || t("Instruments not set yet")}
            </span>
          </span>
        </div>
        <p className="text-xs text-zinc-500">
          {ratingText(tc.rating, t)} · {t(mine.length === 1 ? "{n} performance" : "{n} performances", { n: mine.length })} · {joinedText(tc.created_at, t)}
        </p>
        {mine.length > 0 && (
          <ul className="space-y-1 text-sm">
            {mine.slice(0, 2).map((v) => (
              <li key={v.id} className="truncate">
                ▶ {libraryPieceLabel(v)}
              </li>
            ))}
          </ul>
        )}
        <PriceList prices={tc.prices} fx={fx} compact />
        {priced && tc.prices && (
          <p className="text-sm font-semibold">
            {t("Your {n}-minute recording", { n: filters.length })}: <Won won={priceFor(tc.prices, filters.length)} fx={fx} />
          </p>
        )}
        {busyUntil(busyOf.get(tc.id) ?? []) ? (
          <p className="text-xs text-amber-800">{t("Busy until {day}", { day: formatDay(busyUntil(busyOf.get(tc.id) ?? [])!, t.locale) })}</p>
        ) : null}
        {tc.background && <p className="line-clamp-2 flex-1 text-sm text-zinc-700">{translations[tc.background] ?? tc.background}</p>}
        <span className="text-sm font-semibold">{t("View portfolio →")}</span>
      </Link>
    );
  };

  return (
    <>
      <nav className="flex flex-wrap gap-2 text-sm" aria-label={t("Instrument")}>
        <Link href={href("")} className={chip(!instrument)}>
          {t("All")}
        </Link>
        {instruments.map((i) => (
          <Link key={i.id} href={href(String(i.id))} className={chip(String(i.id) === instrument)}>
            {t(i.name)}
          </Link>
        ))}
      </nav>
      <form className="flex flex-wrap items-end gap-3 rounded-lg border border-zinc-200 bg-white p-4 text-sm">
        {instrument && <input type="hidden" name="instrument" value={instrument} />}
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          {t("My recording")}
          <select name="length" defaultValue={filters.length} className={select}>
            {PRICE_TIERS.map((tier) => (
              <option key={tier.minutes} value={tier.minutes}>
                {t("up to {n} min", { n: tier.minutes })}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          {t("Price from")}
          <select name="min" defaultValue={filters.min || ""} className={select}>
            <option value="">{t("Any")}</option>
            {steps.map((w) => (
              <option key={w} value={w}>
                {formatWon(w)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          {t("Price to")}
          <select name="max" defaultValue={filters.max || ""} className={select}>
            <option value="">{t("Any")}</option>
            {steps.map((w) => (
              <option key={w} value={w}>
                {formatWon(w)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          {t("Critique language")}
          <select name="language" defaultValue={filters.language} className={select}>
            <option value="">{t("Any")}</option>
            {CRITIQUE_LANGUAGES.map(([code, name]) => (
              <option key={code} value={code}>
                {t(name)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 py-1.5">
          <input type="checkbox" name="available" value="1" defaultChecked={filters.available} />
          {t("Available now")}
        </label>
        <label className="flex items-center gap-2 py-1.5">
          <input type="checkbox" name="verified" value="1" defaultChecked={filters.verified} />
          {t("Verified only")}
        </label>
        <button className="rounded-md bg-zinc-900 px-4 py-1.5 font-medium text-white hover:bg-zinc-700">{t("Find")}</button>
        <Link href={instrument ? `/teachers?instrument=${instrument}` : "/teachers"} className="py-1.5 text-zinc-600 hover:text-zinc-900">
          {t("Clear")}
        </Link>
      </form>
      {fresh.length > 0 && (
        <section className="space-y-2 rounded-xl bg-amber-50 p-4">
          <h2 className="font-bold">{t("New teachers")}</h2>
          <p className="text-sm text-zinc-600">{t("Recently joined and not verified yet. Watch them play and decide for yourself.")}</p>
          <ul className="grid gap-5 sm:grid-cols-2">
            {fresh.map((tc) => (
              <li key={tc.id}>{card(tc)}</li>
            ))}
          </ul>
        </section>
      )}
      {shown.length === 0 ? (
        <p className="text-sm text-zinc-600">
          {filtering
            ? t("No teachers match these filters.")
            : instrumentName
              ? t("No {instrument} teachers yet.", { instrument: t(instrumentName) })
              : t("No teachers yet.")}
        </p>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2">
          {shown
            .filter((tc) => !fresh.includes(tc))
            .map((tc) => (
              <li key={tc.id}>{card(tc)}</li>
            ))}
        </ul>
      )}
    </>
  );
}
