import { en, type T } from "@/lib/i18n/translate";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type Rule = "degree" | "soloist" | "member";
export const RULES: Rule[] = ["degree", "soloist", "member"];

// A public badge: an approved, unexpired verification (no proof, no documents).
export type Badge = { instructor_id: string; verified_year: number; rule: Rule; child_safety_checked: boolean; expires_at: string };

export type Orchestra = { id: number; name: string; city: string | null; country: string | null };

export type Proof = {
  school?: string;
  degree?: string;
  year?: number;
  orchestra_id?: number;
  orchestra_other?: string;
  date?: string;
  position?: string;
  link?: string;
};

export type VerificationRequest = {
  id: string;
  instructor_id: string;
  rule: Rule;
  proof: Proof;
  document_path: string | null;
  status: "pending" | "approved" | "rejected" | "removed";
  created_at: string;
  decided_at: string | null;
  reject_reason: string | null;
  identity_checked_on: string | null;
  child_safety_checked_on: string | null;
  approved_at: string | null;
  expires_at: string | null;
  reminder_sent_at: string | null;
  removed_reason: string | null;
};

export const VERIFICATION_SELECT =
  "id, instructor_id, rule, proof, document_path, status, created_at, decided_at, reject_reason, identity_checked_on, child_safety_checked_on, approved_at, expires_at, reminder_sent_at, removed_reason";

export const DOC_BUCKET = "verification-docs";
export const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const MAX_DOC_BYTES = 10 * 1024 * 1024;
// Teachers can renew in the last month of their badge.
export const RENEW_DAYS = 31;

export async function loadBadges(supabase: Client) {
  const { data } = await supabase.rpc("teacher_badges");
  return new Map(((data ?? []) as Badge[]).map((b) => [b.instructor_id, b]));
}

export function badgeText(b: Pick<Badge, "verified_year">, t: T = en) {
  return t("Verified {year}", { year: b.verified_year });
}

export function badgeTooltip(t: T = en) {
  return t("VirtuosoConnect checked this teacher's degree or orchestra experience and identity");
}

export function ruleTitle(rule: Rule, t: T = en) {
  return {
    degree: t("A music degree (bachelor's or higher)"),
    soloist: t("Performed as a soloist with a well-known orchestra"),
    member: t("A current member of a well-known orchestra"),
  }[rule];
}

// Shown on the portfolio next to the badge.
export function ruleMet(rule: Rule, t: T = en) {
  return {
    degree: t("Verified music degree"),
    soloist: t("Verified soloist with a well-known orchestra"),
    member: t("Verified member of a well-known orchestra"),
  }[rule];
}

export function orchestraName(p: Proof, orchestras: Orchestra[]) {
  return p.orchestra_other ?? orchestras.find((o) => o.id === p.orchestra_id)?.name ?? "";
}

// One line of proof, for the teacher's own view and the admin page.
export function proofText(rule: Rule, p: Proof, orchestras: Orchestra[], t: T = en) {
  if (rule === "degree") return `${p.degree ?? ""}, ${p.school ?? ""} (${p.year ?? ""})`;
  const orchestra = orchestraName(p, orchestras) + (p.orchestra_other ? ` (${t("not on the list")})` : "");
  return rule === "soloist" ? `${orchestra} · ${p.date ?? ""}` : `${orchestra} · ${p.position ?? ""}`;
}

// The badge year, as in the database (Korean time).
export function kstYear(iso: string) {
  return Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Seoul" }).format(new Date(iso)));
}

// Days left until an ISO time (negative once it has passed).
export function daysUntil(iso: string) {
  return (Date.parse(iso) - Date.now()) / 86_400_000;
}

// "28 December 2027" / "2027년 12월 28일", in Korean time.
export function formatDate(iso: string, locale: string) {
  return new Date(iso).toLocaleDateString(locale === "ko" ? "ko-KR" : "en-GB", { timeZone: "Asia/Seoul", dateStyle: "long" });
}
