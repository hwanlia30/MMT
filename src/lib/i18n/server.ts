import { cookies, headers } from "next/headers";
import { COUNTRY_COOKIE, LANG_COOKIE, browserCountry, isLocale, pickLocale, type Locale } from "./config";
import { makeT } from "./translate";

export async function getLocale(): Promise<Locale> {
  const saved = (await cookies()).get(LANG_COOKIE)?.value;
  return isLocale(saved) ? saved : pickLocale((await headers()).get("accept-language"));
}

export async function getT() {
  return makeT(await getLocale());
}

/** The country from the cookie (set on the first visit or in My account). */
export async function getCountryCookie() {
  const saved = (await cookies()).get(COUNTRY_COOKIE)?.value;
  return saved && /^[A-Z]{2}$/.test(saved) ? saved : browserCountry((await headers()).get("accept-language"));
}
