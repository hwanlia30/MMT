import type { PieceOption } from "@/app/critiques/new/SubmissionForm";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

// Pieces with their movements, labelled for the request and library forms.
export async function loadPieceOptions(supabase: Client): Promise<PieceOption[]> {
  const { data } = await supabase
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
    >();
  return (data ?? [])
    .map((p) => ({
      id: p.id,
      label: `${p.composers.name}: ${p.title}${p.catalog_number ? `, ${p.catalog_number}` : ""}`,
      instrumentId: p.instrument_id,
      movements: [...p.movements].sort((a, b) => a.number - b.number),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
