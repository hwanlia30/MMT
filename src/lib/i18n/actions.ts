"use server";

import { cookies } from "next/headers";
import { COOKIE_MAX_AGE, LANG_COOKIE, isLocale } from "./config";

// Setting the cookie makes Next.js render the current page again in the new language.
export async function setLanguage(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LANG_COOKIE, locale, { path: "/", maxAge: COOKIE_MAX_AGE, sameSite: "lax" });
}
