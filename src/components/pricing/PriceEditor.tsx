"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { PRICE_TIERS, feePercent, formatWon, platformFee, priceProblem, teacherEarns, type TeacherPrices } from "@/lib/pricing";

const field = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";

// The teacher types what students pay for each length and sees, as they type,
// what they earn and what VirtuosoConnect keeps.
export function PriceEditor({ prices, action }: { prices: TeacherPrices | null; action: (formData: FormData) => void }) {
  const t = useT();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(PRICE_TIERS.map((tier) => [tier.field, prices ? String(prices[tier.field]) : ""])),
  );

  return (
    <form action={action} className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
      <div>
        <h2 className="font-semibold">{t("Your prices")}</h2>
        <p className="text-sm text-zinc-600">
          {t("What students pay for one critique, by recording length. The price is chosen from the length of the recording they send. You earn {you}%; VirtuosoConnect keeps {fee}%.", { you: 100 - feePercent, fee: feePercent })}
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {PRICE_TIERS.map((tier) => {
          const raw = values[tier.field];
          const won = Number(raw);
          const problem = raw ? priceProblem(won, tier.minutes, t) : null;
          const ok = raw !== "" && !problem;
          return (
            <div key={tier.field} className="space-y-2 rounded-md border border-zinc-200 p-4">
              <label className="block space-y-1 text-sm font-medium">
                <span>{t("Up to {n} minutes (₩)", { n: tier.minutes })}</span>
                <input
                  name={tier.field}
                  type="number"
                  inputMode="numeric"
                  min={tier.min}
                  max={tier.max}
                  step={100}
                  required
                  value={raw}
                  onChange={(e) => setValues((v) => ({ ...v, [tier.field]: e.target.value }))}
                  className={`${field} ${problem ? "border-red-500" : ""}`}
                  aria-describedby={`${tier.field}-help`}
                />
              </label>
              <p id={`${tier.field}-help`} className="text-xs text-zinc-500">
                {t("Allowed: {min} – {max}. Most teachers charge {low} – {high} for {n} minutes.", { min: formatWon(tier.min), max: formatWon(tier.max), low: formatWon(tier.typical[0]), high: formatWon(tier.typical[1]), n: tier.minutes })}
              </p>
              {problem && <p className="text-xs text-red-700">{problem}</p>}
              <dl className="space-y-0.5 text-sm" aria-live="polite">
                <div className="flex justify-between">
                  <dt className="text-zinc-600">{t("Students pay")}</dt>
                  <dd className="font-medium">{ok ? formatWon(won) : "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-600">{t("You earn")}</dt>
                  <dd className="font-semibold text-emerald-800">{ok ? formatWon(teacherEarns(won)) : "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-600">{t("VirtuosoConnect fee ({n}%)", { n: feePercent })}</dt>
                  <dd>{ok ? formatWon(platformFee(won)) : "—"}</dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>
      <button className="btn-press rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">{t("Save prices")}</button>
    </form>
  );
}
