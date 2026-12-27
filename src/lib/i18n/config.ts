// Interface languages. The choice is kept in a cookie for a year; on the
// first visit it comes from the browser's language (see src/lib/supabase/proxy.ts).
export const LOCALES = ["en", "ko"] as const;
export type Locale = (typeof LOCALES)[number];
export const LANG_COOKIE = "lang";
export const COUNTRY_COOKIE = "country";
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);

/** Parses an Accept-Language header into language tags, best first. */
export function browserLanguages(header: string | null) {
  return (header ?? "")
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { tag: tag.toLowerCase(), q: q ? Number(q.slice(2)) || 0 : 1 };
    })
    .filter((x) => x.tag && x.tag !== "*")
    .sort((a, b) => b.q - a.q)
    .map((x) => x.tag);
}

/** Korean if the browser prefers Korean over English, else English. */
export function pickLocale(header: string | null): Locale {
  for (const tag of browserLanguages(header)) {
    if (tag.startsWith("ko")) return "ko";
    if (tag.startsWith("en")) return "en";
  }
  return "en";
}

/** The country in the browser's first language tag with a region, e.g. en-US → US. */
export function browserCountry(header: string | null) {
  for (const tag of browserLanguages(header)) {
    const region = tag.split("-").find((p, i) => i > 0 && /^[a-z]{2}$/.test(p));
    if (region) return region.toUpperCase();
  }
  return browserLanguages(header)[0]?.startsWith("ko") ? "KR" : null;
}
