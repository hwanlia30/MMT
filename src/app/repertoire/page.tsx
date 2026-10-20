import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

const PERIODS = [
  ["baroque", "Baroque"],
  ["classical", "Classical"],
  ["romantic", "Romantic"],
  ["twentieth_century", "20th century"],
  ["contemporary", "Contemporary"],
] as const;

type CatalogPiece = {
  id: number;
  title: string;
  title_ko: string | null;
  catalog_number: string | null;
  key: string | null;
  instrument_name: string;
  composer_name: string;
  period: string;
  tag_names: string[];
};

type RequiredPiece = {
  piece_id: number;
  choice_group: number | null;
  bars_from: number | null;
  bars_to: number | null;
  notes: string | null;
  movements: { number: number; title: string } | null;
};

const select = "rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm";

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function RepertoirePage({ searchParams }: PageProps<"/repertoire">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Repertoire</h1>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading pieces…</p>}>
          <Repertoire searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

// The filters come from the URL, so this part renders per request.
async function Repertoire({ searchParams }: Pick<PageProps<"/repertoire">, "searchParams">) {
  const params = await searchParams;
  const filters = {
    instrument: one(params.instrument) ?? "",
    period: one(params.period) ?? "",
    composer: one(params.composer) ?? "",
    tag: one(params.tag) ?? "",
    exam: one(params.exam) ?? "",
  };

  const supabase = await createClient();

  // Options for the filter dropdowns.
  const [instruments, composers, tags, exams] = await Promise.all([
    supabase.from("instruments").select("slug, name, name_ko").order("id"),
    supabase.from("composers").select("id, name").order("name"),
    supabase.from("tags").select("id, type, name").order("type").order("name"),
    supabase
      .from("exam_requirements")
      .select("id, year, department, notes, universities(name), instruments(name)")
      .order("year", { ascending: false }),
  ]);

  // An exam filter narrows the list to the pieces that audition asks for.
  let required: RequiredPiece[] = [];
  if (filters.exam) {
    const { data } = await supabase
      .from("exam_required_pieces")
      .select("piece_id, choice_group, bars_from, bars_to, notes, movements(number, title)")
      .eq("requirement_id", filters.exam)
      .returns<RequiredPiece[]>();
    required = data ?? [];
  }

  let query = supabase.from("piece_catalog").select("*").order("composer_name").order("title");
  if (filters.instrument) query = query.eq("instrument", filters.instrument);
  if (filters.period) query = query.eq("period", filters.period);
  if (filters.composer) query = query.eq("composer_id", filters.composer);
  if (filters.tag) query = query.contains("tag_ids", [Number(filters.tag)]);
  if (filters.exam) query = query.in("id", required.map((r) => r.piece_id));
  const { data: pieces, error } = await query.returns<CatalogPiece[]>();

  const selectedExam = exams.data?.find((e) => String(e.id) === filters.exam);

  return (
    <div className="space-y-6">
      {/* A plain GET form: every filter combination is a shareable URL. */}
      <form className="flex flex-wrap items-end gap-3 rounded-lg border border-zinc-200 bg-white p-4">
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          Instrument
          <select name="instrument" defaultValue={filters.instrument} className={select}>
            <option value="">All</option>
            {instruments.data?.map((i) => (
              <option key={i.slug} value={i.slug}>
                {i.name} · {i.name_ko}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          Period
          <select name="period" defaultValue={filters.period} className={select}>
            <option value="">All</option>
            {PERIODS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          Composer
          <select name="composer" defaultValue={filters.composer} className={select}>
            <option value="">All</option>
            {composers.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          Tag
          <select name="tag" defaultValue={filters.tag} className={select}>
            <option value="">All</option>
            {tags.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.type}: {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-600">
          Entrance exam (Ipsi-gok)
          <select name="exam" defaultValue={filters.exam} className={select}>
            <option value="">Any</option>
            {exams.data?.map((e) => (
              <option key={e.id} value={e.id}>
                {/* Supabase types embedded one-to-one rows loosely; they are single objects here. */}
                {(e.universities as unknown as { name: string })?.name} · {e.year} ·{" "}
                {(e.instruments as unknown as { name: string })?.name}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-md bg-zinc-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-zinc-700">
          Filter
        </button>
        <a href="/repertoire" className="py-1.5 text-sm text-zinc-600 hover:text-zinc-900">
          Clear
        </a>
      </form>

      {selectedExam?.notes && (
        <p className="rounded-md bg-zinc-100 p-3 text-sm text-zinc-700">{selectedExam.notes}</p>
      )}

      {error && <p className="text-sm text-red-700">Could not load pieces: {error.message}</p>}

      <p className="text-sm text-zinc-600">{pieces?.length ?? 0} pieces</p>

      <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
        {pieces?.map((p) => (
          <li key={p.id} className="space-y-1 p-4">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-medium">
                {p.composer_name}: {p.title}
              </span>
              <span className="text-sm text-zinc-600">
                {[p.key, p.catalog_number].filter(Boolean).join(", ")}
              </span>
            </div>
            <div className="text-sm text-zinc-500">
              {p.title_ko} · {p.instrument_name} ·{" "}
              {PERIODS.find(([value]) => value === p.period)?.[1]}
            </div>
            <div className="flex flex-wrap gap-1">
              {p.tag_names.map((t) => (
                <span key={t} className="rounded bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700">
                  {t}
                </span>
              ))}
            </div>
            {required
              .filter((r) => r.piece_id === p.id)
              .map((r, i) => (
                <p key={i} className="text-sm text-indigo-800">
                  Required:{" "}
                  {r.movements ? `mvt. ${r.movements.number} (${r.movements.title})` : "whole piece"}
                  {r.bars_from && ` · bars ${r.bars_from}–${r.bars_to ?? "end"}`}
                  {r.choice_group && ` · choose one from group ${r.choice_group}`}
                  {r.notes && ` · ${r.notes}`}
                </p>
              ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
