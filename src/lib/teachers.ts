import type { TeacherPrices } from "@/lib/pricing";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type Teacher = {
  id: string;
  display_name: string | null;
  instrument_ids: number[];
  background: string | null;
  sample_critique: string | null;
  suspended: boolean;
};

export type Rating = { instructor_id: string; average: number | null; ratings: number; delivered: number };

// Teachers (a public directory) with their instruments' names and ratings.
export async function loadTeachers(supabase: Client, id?: string) {
  let query = supabase
    .from("profiles")
    .select("id, display_name, instrument_ids, background, sample_critique, suspended")
    .eq("role", "instructor")
    .eq("suspended", false)
    .order("display_name");
  if (id) query = query.eq("id", id);
  let priceQuery = supabase.from("teacher_prices").select("instructor_id, price_5, price_10, price_15");
  if (id) priceQuery = priceQuery.eq("instructor_id", id);
  const [{ data: teachers }, { data: instruments }, { data: ratings }, { data: prices }] = await Promise.all([
    query.returns<Teacher[]>(),
    supabase.from("instruments").select("id, name"),
    supabase.rpc("instructor_ratings"),
    priceQuery.returns<(TeacherPrices & { instructor_id: string })[]>(),
  ]);
  const priceOf = new Map((prices ?? []).map((p) => [p.instructor_id, { price_5: p.price_5, price_10: p.price_10, price_15: p.price_15 }]));
  const instrumentName = new Map((instruments ?? []).map((i) => [i.id, i.name]));
  const ratingOf = new Map(((ratings ?? []) as Rating[]).map((r) => [r.instructor_id, r]));
  return {
    instruments: instruments ?? [],
    teachers: (teachers ?? []).map((t) => ({
      ...t,
      instrumentNames: (t.instrument_ids ?? []).map((i) => instrumentName.get(i)).filter(Boolean) as string[],
      rating: ratingOf.get(t.id) ?? null,
      prices: priceOf.get(t.id) ?? null,
    })),
  };
}

export function ratingText(r: Rating | null) {
  if (!r || !r.ratings) return r?.delivered ? `${r.delivered} critiques, not rated yet` : "New teacher";
  return `★ ${r.average} from ${r.ratings} rating${r.ratings > 1 ? "s" : ""}`;
}
