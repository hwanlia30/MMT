// The shape of a critique request as the list pages load it.
export type RequestRow = {
  id: string;
  status: string;
  assigned_at: string | null;
  due_at: string | null;
  created_at: string;
  instructor: { display_name: string | null } | null;
  submissions: {
    piece_text: string | null;
    target_schools: string;
    audition_date: string;
    focus_tags: string[];
    question: string | null;
    duration_seconds: number;
    student: { display_name: string | null } | null;
    instruments: { name: string };
    pieces: { title: string; composers: { name: string } } | null;
    movements: { number: number; title: string } | null;
  };
};

export const REQUEST_SELECT = `
  id, status, assigned_at, due_at, created_at,
  instructor:profiles!critique_requests_instructor_id_fkey(display_name),
  submissions(
    piece_text, target_schools, audition_date, focus_tags, question, duration_seconds,
    student:profiles!submissions_student_id_fkey(display_name),
    instruments(name), pieces(title, composers(name)), movements(number, title)
  )`;

export function pieceLabel(s: RequestRow["submissions"]) {
  if (!s.pieces) return s.piece_text ?? "";
  const movement = s.movements ? ` · ${s.movements.number}. ${s.movements.title}` : "";
  return `${s.pieces.composers.name}: ${s.pieces.title}${movement}`;
}
