import { en, type T } from "@/lib/i18n/translate";
import type { TeacherPrices } from "@/lib/pricing";
import type { createClient } from "@/lib/supabase/server";
import { loadBadges, type Badge } from "@/lib/verification";

type Client = Awaited<ReturnType<typeof createClient>>;

export type Teacher = {
  id: string;
  display_name: string | null;
  instrument_ids: number[];
  background: string | null;
  sample_critique: string | null;
  suspended: boolean;
  created_at: string;
  education: unknown;
  teaching_years: number | null;
  ensembles: string | null;
  languages: string[];
};

export type Rating = { instructor_id: string; average: number | null; ratings: number; delivered: number };

// Teachers (a public directory) with their instruments' names and ratings.
export async function loadTeachers(supabase: Client, id?: string) {
  let query = supabase
    .from("profiles")
    .select("id, display_name, instrument_ids, background, sample_critique, suspended, created_at, education, teaching_years, ensembles, languages")
    .eq("role", "instructor")
    .eq("suspended", false)
    .order("display_name");
  if (id) query = query.eq("id", id);
  let priceQuery = supabase.from("teacher_prices").select("instructor_id, price_5, price_10, price_15");
  if (id) priceQuery = priceQuery.eq("instructor_id", id);
  const [{ data: teachers }, { data: instruments }, { data: ratings }, { data: prices }, { data: summaries }, badges] = await Promise.all([
    query.returns<Teacher[]>(),
    supabase.from("instruments").select("id, name"),
    supabase.rpc("instructor_ratings"),
    priceQuery.returns<(TeacherPrices & { instructor_id: string })[]>(),
    supabase.rpc("teacher_summaries"),
    loadBadges(supabase),
  ]);
  const deliveredOf = new Map(((summaries ?? []) as { instructor_id: string; delivered: number }[]).map((x) => [x.instructor_id, x.delivered]));
  const priceOf = new Map((prices ?? []).map((p) => [p.instructor_id, { price_5: p.price_5, price_10: p.price_10, price_15: p.price_15 }]));
  const instrumentName = new Map((instruments ?? []).map((i) => [i.id, i.name]));
  const ratingOf = new Map(((ratings ?? []) as Rating[]).map((r) => [r.instructor_id, r]));
  return {
    instruments: instruments ?? [],
    badges,
    teachers: sortTeachers(
      (teachers ?? []).map((t) => ({
        ...t,
        instrumentNames: (t.instrument_ids ?? []).map((i) => instrumentName.get(i)).filter(Boolean) as string[],
        rating: ratingOf.get(t.id) ?? null,
        prices: priceOf.get(t.id) ?? null,
        delivered: deliveredOf.get(t.id) ?? 0,
        badge: badges.get(t.id) ?? null,
      })),
    ),
  };
}

type Ranked = { display_name: string | null; rating: Rating | null; delivered: number; badge: Badge | null };

// Verified teachers first; within each group, by rating, then critiques delivered.
export function compareTeachers(a: Ranked, b: Ranked) {
  return (
    Number(Boolean(b.badge)) - Number(Boolean(a.badge)) ||
    (b.rating?.ratings ? (b.rating.average ?? 0) : -1) - (a.rating?.ratings ? (a.rating.average ?? 0) : -1) ||
    b.delivered - a.delivered ||
    (a.display_name ?? "").localeCompare(b.display_name ?? "")
  );
}

export function sortTeachers<X extends Ranked>(list: X[]) {
  return [...list].sort(compareTeachers);
}

// A row of 1–2 unverified teachers near the top, so new teachers are seen too.
// Prefers those who joined most recently.
export function newTeachers<X extends Ranked & { id: string; created_at: string }>(list: X[], count = 2) {
  return list
    .filter((x) => !x.badge)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, count);
}

export function ratingText(r: Rating | null, t: T = en) {
  if (!r || !r.ratings) return r?.delivered ? t("{n} critiques, not rated yet", { n: r.delivered }) : t("New teacher");
  return t(r.ratings > 1 ? "★ {avg} from {n} ratings" : "★ {avg} from {n} rating", { avg: r.average ?? 0, n: r.ratings });
}
