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

// What the student is preparing for (PRD: required with every request).
export const GOALS = [
  ["audition", "Audition"],
  ["festival", "Festival or program"],
  ["competition", "Competition"],
  ["general", "General improvement"],
] as const;

export function goalLabel(value: string) {
  return GOALS.find(([v]) => v === value)?.[1] ?? value;
}

export const MAX_REQUEST_CHARS = 500;

// PRD §2: the kinds of students, used to read pilot results per group.
export const MUSICIAN_TYPES = [
  ["beginner", "Beginner"],
  ["extracurricular", "Music is my main extracurricular"],
  ["major", "Preparing to major in music"],
] as const;

export const KIND_LABELS: Record<string, string> = {
  plan: "Critique",
  trial: "Free trial (no longer offered)",
};

// Token prices. They must match the database: submit_critique_request() takes
// 1 token per critique and continue_cost() is the price of keeping a teacher.
export const CRITIQUE_TOKENS = 1;
export const KEEP_LEARNING_TOKENS = 3;
