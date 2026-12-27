// Teacher profile details and critique-time figures.

// Languages a teacher can critique in. Keep in step with languages_known in
// supabase/migrations/20261227100000_teacher_profiles.sql.
export const CRITIQUE_LANGUAGES: [string, string][] = [
  ["ko", "Korean"],
  ["en", "English"],
  ["ja", "Japanese"],
  ["zh", "Chinese"],
  ["de", "German"],
  ["fr", "French"],
  ["es", "Spanish"],
  ["it", "Italian"],
  ["ru", "Russian"],
];
export const languageName = (code: string) => CRITIQUE_LANGUAGES.find(([c]) => c === code)?.[1] ?? code;

/** Critique-time and speed figures appear only from this many delivered critiques. */
export const MIN_CRITIQUES_FOR_STATS = 3;
export const MAX_EDUCATION = 3;
export const MAX_LINKS = 10;

export type Education = { school: string; degree: string };

export type TeacherStats = {
  joined_at: string;
  delivered: number;
  studio_seconds: number;
  median_hours: number | null;
  avg_seconds_5: number | null;
  count_5: number;
  avg_seconds_10: number | null;
  count_10: number;
  avg_seconds_15: number | null;
  count_15: number;
};

export function joinedText(iso: string) {
  return `Joined ${new Date(iso).toLocaleDateString("en-US", { timeZone: "Asia/Seoul", month: "long", year: "numeric" })}`;
}

export const minutesText = (seconds: number) => {
  const m = Math.max(1, Math.round(seconds / 60));
  return `${m} minute${m === 1 ? "" : "s"}`;
};

export function hoursText(seconds: number) {
  const h = seconds / 3600;
  return h < 1 ? minutesText(seconds) : `${h < 10 ? h.toFixed(1).replace(/\.0$/, "") : Math.round(h)} hours`;
}

// "usually 2 days" from the median hours between assignment and delivery.
export function turnaroundText(hours: number) {
  if (hours < 24) return "usually within a day";
  const days = Math.round(hours / 24);
  return `usually ${days} day${days === 1 ? "" : "s"}`;
}

/** Per-length averages, only for lengths with enough critiques of their own. */
export function averagesByLength(s: TeacherStats) {
  return ([5, 10, 15] as const)
    .map((m) => ({ minutes: m, avg: s[`avg_seconds_${m}`], count: s[`count_${m}`] }))
    .filter((x) => x.avg !== null && x.count >= MIN_CRITIQUES_FOR_STATS) as { minutes: 5 | 10 | 15; avg: number; count: number }[];
}

export function parseEducation(value: unknown): Education[] {
  return Array.isArray(value)
    ? value
        .filter((e): e is Education => !!e && typeof e === "object" && typeof (e as Education).school === "string")
        .map((e) => ({ school: e.school, degree: typeof e.degree === "string" ? e.degree : "" }))
    : [];
}

// Only https links, so a link can't run script or point at a local file.
export function safeLink(url: string) {
  try {
    const u = new URL(url.trim());
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}
