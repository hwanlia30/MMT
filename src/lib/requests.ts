import { en, type T } from "@/lib/i18n/translate";

// How pages load critique requests.
//
// Students and admins read the tables directly (Row Level Security limits
// students to their own). Teachers never do: they call instructor_requests(),
// which gives them a student code instead of an identity on anonymous requests.

type PieceFields = {
  piece_text: string | null;
  pieces: { title: string; composers: { name: string } } | null;
  movements: { number: number; title: string } | null;
};

export type RequestRow = {
  id: string;
  status: string;
  assigned_at: string | null;
  due_at: string | null;
  created_at: string;
  student_code: string;
  instructor: { id: string; display_name: string | null } | null;
  submissions: PieceFields & {
    id: string;
    kind: string;
    is_anonymous: boolean;
    goal: string;
    special_request: string;
    target_schools: string | null;
    audition_date: string | null;
    focus_tags: string[];
    duration_seconds: number;
    student: { display_name: string | null } | null;
    instruments: { name: string };
  };
};

export const REQUEST_SELECT = `
  id, status, assigned_at, due_at, created_at, student_code,
  instructor:profiles!critique_requests_instructor_id_fkey(id, display_name),
  submissions(
    id, kind, is_anonymous, goal, special_request, piece_text, target_schools, audition_date,
    focus_tags, duration_seconds,
    student:profiles!submissions_student_id_fkey(display_name),
    instruments(name), pieces(title, composers(name)), movements(number, title)
  )`;

export function pieceLabel(s: PieceFields) {
  if (!s.pieces) return s.piece_text ?? "";
  const movement = s.movements ? ` · ${s.movements.number}. ${s.movements.title}` : "";
  return `${s.pieces.composers.name}: ${s.pieces.title}${movement}`;
}

// One row of instructor_requests(): what a teacher may see about a request.
export type InstructorRequest = {
  request_id: string;
  status: string;
  assigned_at: string | null;
  due_at: string | null;
  created_at: string;
  student_code: string;
  student_name: string | null; // null when the student sent anonymously
  is_anonymous: boolean;
  kind: string;
  instrument: string;
  composer: string | null;
  piece_title: string | null;
  movement_number: number | null;
  movement_title: string | null;
  piece_text: string | null;
  goal: string;
  special_request: string;
  focus_tags: string[];
  target_schools: string | null;
  audition_date: string | null;
  duration_seconds: number;
  video_path: string;
  score_path: string | null;
};

export function instructorPieceLabel(r: InstructorRequest) {
  if (!r.piece_title) return r.piece_text ?? "";
  const movement = r.movement_number ? ` · ${r.movement_number}. ${r.movement_title}` : "";
  return `${r.composer}: ${r.piece_title}${movement}`;
}

// How a teacher refers to the student: their name only if they chose to share it.
export function studentLabel(r: Pick<InstructorRequest, "student_code" | "student_name">, t: T = en) {
  return r.student_name ? `${r.student_name} (${r.student_code})` : t("Student {code}", { code: r.student_code });
}
