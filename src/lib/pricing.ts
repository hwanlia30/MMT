import { en, type T } from "@/lib/i18n/translate";
// Critique prices. Teachers set what the student pays for each recording
// length; VirtuosoConnect keeps PLATFORM_FEE of it.

/** VirtuosoConnect's share of every critique. Change it here only. */
export const PLATFORM_FEE = 0.3;

/** 1 token = 100 won (also won_per_token() in the database). */
export const WON_PER_TOKEN = 100;

/** Keeping a teacher costs this many critiques at their price for the same length
 *  (also keep_learning_critiques() in the database). */
export const KEEP_LEARNING_CRITIQUES = 3;

export type LengthMinutes = 5 | 10 | 15;

// Allowed student prices per length. Keep in step with the checks in
// supabase/migrations/20261227000000_teacher_prices.sql.
export const PRICE_TIERS: { minutes: LengthMinutes; field: "price_5" | "price_10" | "price_15"; min: number; max: number; typical: [number, number] }[] = [
  { minutes: 5, field: "price_5", min: 12000, max: 26000, typical: [15000, 20000] },
  { minutes: 10, field: "price_10", min: 20000, max: 43000, typical: [25000, 35000] },
  { minutes: 15, field: "price_15", min: 28000, max: 60000, typical: [35000, 48000] },
];

export type TeacherPrices = { price_5: number; price_10: number; price_15: number };

/** The price length for a recording: up to 5, 10 or 15 minutes. */
export function lengthFor(seconds: number): LengthMinutes {
  return seconds <= 300 ? 5 : seconds <= 600 ? 10 : 15;
}

export function priceFor(prices: TeacherPrices, minutes: LengthMinutes) {
  return prices[`price_${minutes}`];
}

export const tokensFor = (won: number) => Math.round(won / WON_PER_TOKEN);
export const teacherEarns = (won: number) => Math.round(won * (1 - PLATFORM_FEE));
export const platformFee = (won: number) => won - teacherEarns(won);
export const feePercent = Math.round(PLATFORM_FEE * 100);

export function formatWon(won: number) {
  return `₩${won.toLocaleString("en-US")}`;
}

export function tokenText(tokens: number, t: T = en) {
  return t(tokens === 1 ? "{n} token" : "{n} tokens", { n: tokens.toLocaleString("en-US") });
}

/** Problem with a typed price, or null when it is allowed. */
export function priceProblem(won: number, minutes: LengthMinutes, t: T = en) {
  const tier = PRICE_TIERS.find((x) => x.minutes === minutes)!;
  if (!Number.isInteger(won)) return t("Enter a whole number of won.");
  if (won < tier.min || won > tier.max) return t("Choose between {min} and {max}.", { min: formatWon(tier.min), max: formatWon(tier.max) });
  if (won % WON_PER_TOKEN !== 0) return t("Use a multiple of ₩{n}.", { n: WON_PER_TOKEN });
  return null;
}
