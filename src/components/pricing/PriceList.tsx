"use client";

import { useT } from "@/lib/i18n/client";
import type { Fx } from "@/lib/currency";
import { PRICE_TIERS, priceFor, tokenText, tokensFor, type TeacherPrices } from "@/lib/pricing";
import { Won } from "./Won";

// A teacher's three prices. `compact` is one line (for lists). With `fx`,
// prices also show in the student's currency.
export function PriceList({ prices, compact = false, fx = null }: { prices: TeacherPrices | null; compact?: boolean; fx?: Fx }) {
  const t = useT();
  if (!prices) return <p className="text-sm text-zinc-500">{t("Prices not set yet")}</p>;
  if (compact) {
    return (
      <p className="text-sm text-zinc-700">
        {PRICE_TIERS.map((tier, i) => (
          <span key={tier.minutes}>
            {i > 0 && " · "}
            {t("{n} min", { n: tier.minutes })} <Won won={priceFor(prices, tier.minutes)} fx={fx} short />
          </span>
        ))}
      </p>
    );
  }
  return (
    <dl className="grid grid-cols-3 gap-2 text-center">
      {PRICE_TIERS.map((tier) => (
        <div key={tier.minutes} className="rounded-lg border border-zinc-200 bg-white px-3 py-2">
          <dt className="text-xs text-zinc-500">{t("Up to {n} min", { n: tier.minutes })}</dt>
          <dd className="font-semibold">
            <Won won={priceFor(prices, tier.minutes)} fx={fx} />
          </dd>
          <dd className="text-xs text-zinc-500">{tokenText(tokensFor(priceFor(prices, tier.minutes)), t)}</dd>
        </div>
      ))}
    </dl>
  );
}
