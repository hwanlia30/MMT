import { en, type T } from "@/lib/i18n/translate";
// What a critique segment is, shared by the instructor Studio and the
// student viewer. Times are milliseconds on the original video.

export type Segment = {
  id: string;
  inMs: number;
  outMs: number; // equal to inMs for a point marker
  tag: string | null; // one of FOCUS_TAGS
  comment: string;
  demoPath: string | null; // file in the private "demos" bucket
};

// As stored in the database (segments table) and sent to save_critique_draft().
export type SegmentRow = {
  id: string;
  in_ms: number;
  out_ms: number;
  focus_tag: string | null;
  comment: string;
  demo_path: string | null;
};

export const fromRow = (r: SegmentRow): Segment => ({
  id: r.id,
  inMs: r.in_ms,
  outMs: r.out_ms,
  tag: r.focus_tag,
  comment: r.comment,
  demoPath: r.demo_path,
});

export const toRow = (s: Segment): SegmentRow => ({
  id: s.id,
  in_ms: s.inMs,
  out_ms: s.outMs,
  focus_tag: s.tag,
  comment: s.comment,
  demo_path: s.demoPath,
});

// Limits from PRD v2 §5.1 and §5.2 (also enforced in the database).
export const MIN_SEGMENT_MS = 1000;
export const MAX_SEGMENT_MS = 120_000;
export const MIN_SEGMENTS = 3;
export const MAX_COMMENT_CHARS = 2000;
export const MIN_SUMMARY_CHARS = 100;
export const MAX_SUMMARY_CHARS = 3000;
export const MAX_TOP_PRIORITIES = 3;
export const MAX_DEMO_BYTES = 500 * 1024 ** 2;
export const MAX_DEMO_SECONDS = 120;

// Colour per focus tag, for timeline bars and list dots.
export const TAG_COLORS: Record<string, string> = {
  intonation: "#2563eb",
  rhythm: "#d97706",
  bowing: "#059669",
  tone: "#7c3aed",
  phrasing: "#db2777",
  technique: "#0891b2",
  other: "#52525b",
};
export const UNTAGGED_COLOR = "#a1a1aa";

export const isPoint = (s: Pick<Segment, "inMs" | "outMs">) => s.inMs === s.outMs;

export const byStart = (a: Segment, b: Segment) => a.inMs - b.inMs || a.outMs - b.outMs;

// 83450 -> "1:23.4"
export function formatMs(ms: number) {
  const tenths = Math.floor(ms / 100);
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return `${m}:${String(s).padStart(2, "0")}.${tenths % 10}`;
}

export function formatRange(s: Pick<Segment, "inMs" | "outMs">) {
  return isPoint(s) ? formatMs(s.inMs) : `${formatMs(s.inMs)} – ${formatMs(s.outMs)}`;
}

// Makes a range valid: inside the video, at least 1 s and at most 120 s
// (point markers stay points).
export function clampRange(inMs: number, outMs: number, durationMs: number) {
  let a = Math.max(0, Math.min(inMs, outMs));
  let b = Math.min(durationMs, Math.max(inMs, outMs));
  if (a === b) return { inMs: a, outMs: b };
  if (b - a < MIN_SEGMENT_MS) {
    b = Math.min(durationMs, a + MIN_SEGMENT_MS);
    a = Math.max(0, b - MIN_SEGMENT_MS);
  }
  if (b - a > MAX_SEGMENT_MS) a = b - MAX_SEGMENT_MS;
  return { inMs: Math.round(a), outMs: Math.round(b) };
}

// Puts overlapping segments on separate rows of the timeline.
export function assignLanes(segments: Segment[]) {
  const laneEnds: number[] = [];
  const lanes = new Map<string, number>();
  for (const s of [...segments].sort(byStart)) {
    const end = Math.max(s.outMs, s.inMs + 250); // give point markers some width
    let lane = laneEnds.findIndex((e) => e <= s.inMs);
    if (lane === -1) lane = laneEnds.push(end) - 1;
    else laneEnds[lane] = end;
    lanes.set(s.id, lane);
  }
  return { lanes, count: Math.max(1, laneEnds.length) };
}

// Problems that block submitting, shown to the instructor.
export function critiqueProblems(segments: Segment[], summary: string, t: T = en) {
  const problems: string[] = [];
  if (segments.length < MIN_SEGMENTS) {
    problems.push(t("Add at least {min} segments (you have {n}).", { min: MIN_SEGMENTS, n: segments.length }));
  }
  const incomplete = segments.filter((s) => !s.tag || !s.comment.trim()).length;
  if (incomplete) problems.push(t("{n} segment(s) still need a focus tag and a comment.", { n: incomplete }));
  if (summary.trim().length < MIN_SUMMARY_CHARS) {
    problems.push(t("The overall summary needs at least {n} characters.", { n: MIN_SUMMARY_CHARS }));
  }
  return problems;
}
