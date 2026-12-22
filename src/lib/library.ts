// The video library: teachers' own performances with notes on their phrasing.

export type LibraryVideo = {
  id: string;
  title: string;
  explanation: string;
  status: "pending" | "published" | "rejected" | "hidden";
  review_note: string | null;
  duration_seconds: number;
  created_at: string;
  video_path: string;
  instrument_id: number;
  piece_id: number | null;
  piece_text: string | null;
  instruments: { name: string };
  pieces: { title: string; composer_id: number; composers: { name: string } } | null;
  movements: { number: number; title: string } | null;
  instructor: { id: string; display_name: string | null } | null;
  library_chapters?: { id: number; in_ms: number; out_ms: number; title: string; note: string }[];
};

export const LIBRARY_SELECT = `
  id, title, explanation, status, review_note, duration_seconds, created_at, video_path,
  instrument_id, piece_id, piece_text,
  instruments(name), pieces(title, composer_id, composers(name)), movements(number, title),
  instructor:profiles!library_videos_instructor_id_fkey(id, display_name)`;

export function libraryPieceLabel(v: Pick<LibraryVideo, "pieces" | "movements" | "piece_text">) {
  if (!v.pieces) return v.piece_text ?? "";
  const movement = v.movements ? ` · ${v.movements.number}. ${v.movements.title}` : "";
  return `${v.pieces.composers.name}: ${v.pieces.title}${movement}`;
}

export const LIBRARY_STATUS_LABELS: Record<LibraryVideo["status"], string> = {
  pending: "Waiting for review",
  published: "Published",
  rejected: "Not approved",
  hidden: "Hidden",
};

// "Composer: Title · Movement" back into its parts (for pre-filling forms).
export function splitPieceLabel(label: string) {
  const colon = label.indexOf(": ");
  const composer = colon > 0 ? label.slice(0, colon) : "";
  const rest = colon > 0 ? label.slice(colon + 2) : label;
  const dot = rest.indexOf(" · ");
  return {
    composer,
    title: dot >= 0 ? rest.slice(0, dot) : rest,
    movement: dot >= 0 ? rest.slice(dot + 3) : "",
  };
}
