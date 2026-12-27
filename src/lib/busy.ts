// Teachers' busy dates (instructor_busy_dates). Dates are plain calendar days
// in Korean time, stored as YYYY-MM-DD.
import type { Locale } from "@/lib/i18n/config";

export type BusyRange = { id: string; starts_on: string; ends_on: string; note: string | null };

export const MAX_BUSY_NOTE = 200;

// Today's date in Korea, as YYYY-MM-DD (same format as the table).
export function todayKst() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
}

export function formatDay(day: string, locale: Locale = "ko") {
  return new Date(`${day}T12:00:00+09:00`).toLocaleDateString(locale === "ko" ? "ko-KR" : "en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "short",
    day: "numeric",
    weekday: "short",
  });
}

export function formatRange(r: Pick<BusyRange, "starts_on" | "ends_on">, locale: Locale = "ko") {
  return r.starts_on === r.ends_on ? formatDay(r.starts_on, locale) : `${formatDay(r.starts_on, locale)} – ${formatDay(r.ends_on, locale)}`;
}

// Ranges that haven't ended yet, soonest first.
export function upcoming(ranges: BusyRange[], today = todayKst()) {
  return ranges.filter((r) => r.ends_on >= today).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
}

// The last day of the busy stretch covering today (touching ranges joined),
// or null when the teacher is taking critiques now.
export function busyUntil(ranges: BusyRange[], today = todayKst()) {
  let until: string | null = null;
  for (const r of upcoming(ranges, today)) {
    const covers = r.starts_on <= (until ? nextDay(until) : today);
    if (!covers) break;
    if (!until || r.ends_on > until) until = r.ends_on;
  }
  return until;
}

function nextDay(day: string) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
