// Showing prices in the student's currency. Teachers price in won and
// charging stays in won; this is only a guide ("≈ $21 (charged as ₩29,000)").

/** Countries in the Country setting: [code, English name, currency]. */
export const COUNTRIES: [string, string, string][] = [
  ["KR", "South Korea", "KRW"],
  ["US", "United States", "USD"],
  ["CA", "Canada", "CAD"],
  ["GB", "United Kingdom", "GBP"],
  ["AU", "Australia", "AUD"],
  ["NZ", "New Zealand", "NZD"],
  ["JP", "Japan", "JPY"],
  ["CN", "China", "CNY"],
  ["TW", "Taiwan", "TWD"],
  ["HK", "Hong Kong", "HKD"],
  ["SG", "Singapore", "SGD"],
  ["VN", "Vietnam", "VND"],
  ["TH", "Thailand", "THB"],
  ["PH", "Philippines", "PHP"],
  ["ID", "Indonesia", "IDR"],
  ["MY", "Malaysia", "MYR"],
  ["IN", "India", "INR"],
  ["DE", "Germany", "EUR"],
  ["FR", "France", "EUR"],
  ["IT", "Italy", "EUR"],
  ["ES", "Spain", "EUR"],
  ["NL", "Netherlands", "EUR"],
  ["AT", "Austria", "EUR"],
  ["BE", "Belgium", "EUR"],
  ["IE", "Ireland", "EUR"],
  ["FI", "Finland", "EUR"],
  ["CH", "Switzerland", "CHF"],
  ["SE", "Sweden", "SEK"],
  ["NO", "Norway", "NOK"],
  ["DK", "Denmark", "DKK"],
  ["PL", "Poland", "PLN"],
  ["RU", "Russia", "RUB"],
  ["BR", "Brazil", "BRL"],
  ["MX", "Mexico", "MXN"],
];

export const isCountry = (code: unknown): code is string => COUNTRIES.some(([c]) => c === code);
export const currencyFor = (country: string | null) => COUNTRIES.find(([c]) => c === country)?.[2] ?? "KRW";

/** How to show won in another currency: units of `currency` per won. Null means won only. */
export type Fx = { currency: string; perWon: number } | null;

export function formatMoney(amount: number, currency: string, locale: string) {
  return new Intl.NumberFormat(locale === "ko" ? "ko-KR" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

/** "≈ $21" for a won amount, or null when there is nothing to convert. */
export function approx(won: number, fx: Fx, locale: string) {
  if (!fx || fx.currency === "KRW" || !(fx.perWon > 0)) return null;
  return `≈ ${formatMoney(won * fx.perWon, fx.currency, locale)}`;
}
