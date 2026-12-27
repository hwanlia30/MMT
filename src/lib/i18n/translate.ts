import type { Locale } from "./config";
import { ko } from "./ko";

export type Vars = Record<string, string | number>;
/** Translates an English interface string; `{name}` placeholders are filled from vars. */
export type T = ((text: string, vars?: Vars) => string) & { locale: Locale };

const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);

export function makeT(locale: Locale): T {
  const dict: Record<string, string> = locale === "ko" ? ko : {};
  return Object.assign((text: string, vars?: Vars) => fill(dict[text] ?? text, vars), { locale });
}

/** For helpers called without a translator (English). */
export const en = makeT("en");

/** BCP 47 tag for dates and numbers. */
export const dateLocale = (locale: Locale) => (locale === "ko" ? "ko-KR" : "en-US");
