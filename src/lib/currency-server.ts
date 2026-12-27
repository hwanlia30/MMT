import { cacheLife } from "next/cache";
import { getCountryCookie } from "@/lib/i18n/server";
import { currencyFor, isCountry, type Fx } from "@/lib/currency";
import { createClient } from "@/lib/supabase/server";

// Free daily rates with won as the base (no key needed). EXCHANGE_RATES_URL
// can point elsewhere for testing.
const RATES_URL = process.env.EXCHANGE_RATES_URL || "https://open.er-api.com/v6/latest/KRW";

// Fetched at most once a day per server, then cached. A failure is kept only
// for a few minutes, and prices then show in won only.
async function wonRates(): Promise<Record<string, number> | null> {
  "use cache";
  try {
    const res = await fetch(RATES_URL, { signal: AbortSignal.timeout(5000) });
    const body = (await res.json()) as { result?: string; base_code?: string; rates?: Record<string, number> };
    if (!res.ok || body.result !== "success" || body.base_code !== "KRW" || !body.rates) throw new Error("bad rates");
    cacheLife("days");
    return body.rates;
  } catch {
    cacheLife("minutes");
    return null;
  }
}

/** The signed-in person's country: their setting, else the browser's. */
export async function getCountry() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (userId) {
    const { data: me } = await supabase.from("profiles").select("country").eq("id", userId).maybeSingle<{ country: string | null }>();
    if (isCountry(me?.country)) return me.country;
  }
  const fromBrowser = await getCountryCookie();
  return isCountry(fromBrowser) ? fromBrowser : null;
}

/** How to show won in the person's currency, or null for won only. */
export async function getFx(): Promise<Fx> {
  const currency = currencyFor(await getCountry());
  if (currency === "KRW") return null;
  const rates = await wonRates();
  const perWon = rates?.[currency];
  return perWon && perWon > 0 ? { currency, perWon } : null;
}
