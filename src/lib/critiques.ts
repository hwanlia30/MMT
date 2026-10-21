// Shared between the submission form and the pages that display requests.
// Must match the focus_area domain in the database migration.
export const FOCUS_AREAS = [
  ["intonation", "Intonation"],
  ["rhythm", "Rhythm & tempo"],
  ["tone", "Tone"],
  ["bowing", "Bowing (strings)"],
  ["phrasing", "Phrasing & musicality"],
  ["technique", "Left-hand technique"],
  ["dynamics", "Dynamics"],
  ["memory", "Memory & security"],
  ["stage_presence", "Stage presence"],
] as const;

export const MAX_FOCUS_AREAS = 3;

// Must match seconds_per_credit() in the database.
export const SECONDS_PER_CREDIT = 480;

export const MAX_VIDEO_BYTES = 2 * 1024 ** 3;
export const MAX_SCORE_BYTES = 20 * 1024 ** 2;
export const VIDEO_TYPES = ["video/mp4", "video/quicktime"];

export const STATUS_LABELS: Record<string, string> = {
  submitted: "Waiting for an instructor",
  in_review: "Instructor is reviewing",
  delivered: "Feedback ready",
  cancelled: "Cancelled",
};

export function creditsFor(durationSeconds: number) {
  return Math.ceil(durationSeconds / SECONDS_PER_CREDIT);
}

export function formatDuration(seconds: number) {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
