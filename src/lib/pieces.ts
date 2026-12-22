import { mergeComposers, type ComposerName } from "@/lib/composers";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

// Composer names for the composer box: the database's composers plus the
// common list. There is no piece list: students and teachers type the piece
// and movement themselves.
export async function loadComposerNames(supabase: Client): Promise<ComposerName[]> {
  const { data } = await supabase.from("composers").select("name, name_ko");
  return mergeComposers((data ?? []).map((c) => ({ name: c.name, nameKo: c.name_ko })));
}
