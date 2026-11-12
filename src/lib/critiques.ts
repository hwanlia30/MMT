// Shared between the submission form and the pages that display requests.

// The R1 focus tags (PRD v2 §5.1). Must match the focus_tag domain in the
// database migration.
export const FOCUS_TAGS = [
  ["intonation", "Intonation"],
  ["rhythm", "Rhythm / Tempo"],
  ["bowing", "Bowing / Articulation"],
  ["tone", "Tone"],
  ["phrasing", "Phrasing / Musicality"],
  ["technique", "Posture / Technique"],
  ["other", "Other"],
] as const;

export const MAX_FOCUS_TAGS = 3;

// Limits checked again in the database.
export const MAX_VIDEO_SECONDS = 15 * 60;
export const MAX_VIDEO_BYTES = 2 * 1024 ** 3;
export const MAX_SCORE_BYTES = 20 * 1024 ** 2;
export const MAX_QUESTION_CHARS = 500;
export const VIDEO_TYPES = ["video/mp4", "video/quicktime"];

export const STATUS_LABELS: Record<string, string> = {
  unassigned: "Waiting for an instructor",
  assigned: "Assigned",
  in_progress: "Instructor is reviewing",
  delivered: "Feedback ready",
  rated: "Feedback ready",
  cancelled: "Withdrawn",
};

export function focusLabel(value: string) {
  return FOCUS_TAGS.find(([v]) => v === value)?.[1] ?? value;
}

export function formatDuration(seconds: number) {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// Deadlines are stored in UTC and always shown in Korean time.
export function formatKst(iso: string) {
  return new Date(iso).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "short",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function isOverdue(iso: string) {
  return new Date(iso).getTime() < Date.now();
}

export function dueIn(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  const hours = Math.round(Math.abs(ms) / 36e5);
  const text = hours >= 48 ? `${Math.round(hours / 24)} days` : `${hours} h`;
  return ms >= 0 ? `due in ${text}` : `overdue by ${text}`;
}

// Version of the privacy notice at /privacy. Change it whenever the text
// changes, so everyone is asked to accept the new version.
export const PRIVACY_VERSION = "pilot-draft-1";
