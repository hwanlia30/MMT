"use client";

import { useState } from "react";
import { PRICE_TIERS, feePercent, formatWon, platformFee, priceProblem, teacherEarns, type TeacherPrices } from "@/lib/pricing";

const field = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";

// The teacher types what students pay for each length and sees, as they type,
// what they earn and what VirtuosoConnect keeps.
export function PriceEditor({ prices, action }: { prices: TeacherPrices | null; action: (formData: FormData) => void }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(PRICE_TIERS.map((t) => [t.field, prices ? String(prices[t.field]) : ""])),
  );

  return (
    <form action={action} className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
      <div>
        <h2 className="font-semibold">Your prices</h2>
        <p className="text-sm text-zinc-600">
          What students pay for one critique, by recording length. The price is chosen from the length of the recording
          they send. You earn {100 - feePercent}%; VirtuosoConnect keeps {feePercent}%.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {PRICE_TIERS.map((t) => {
          const raw = values[t.field];
          const won = Number(raw);
          const problem = raw ? priceProblem(won, t.minutes) : null;
          const ok = raw !== "" && !problem;
          return (
            <div key={t.field} className="space-y-2 rounded-md border border-zinc-200 p-4">
              <label className="block space-y-1 text-sm font-medium">
                <span>Up to {t.minutes} minutes (₩)</span>
                <input
                  name={t.field}
                  type="number"
                  inputMode="numeric"
                  min={t.min}
                  max={t.max}
                  step={100}
                  required
                  value={raw}
                  onChange={(e) => setValues((v) => ({ ...v, [t.field]: e.target.value }))}
                  className={`${field} ${problem ? "border-red-500" : ""}`}
                  aria-describedby={`${t.field}-help`}
                />
              </label>
              <p id={`${t.field}-help`} className="text-xs text-zinc-500">
                Allowed: {formatWon(t.min)} – {formatWon(t.max)}. Most teachers charge {formatWon(t.typical[0])} –{" "}
                {formatWon(t.typical[1])} for {t.minutes} minutes.
              </p>
              {problem && <p className="text-xs text-red-700">{problem}</p>}
              <dl className="space-y-0.5 text-sm" aria-live="polite">
                <div className="flex justify-between">
                  <dt className="text-zinc-600">Students pay</dt>
                  <dd className="font-medium">{ok ? formatWon(won) : "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-600">You earn</dt>
                  <dd className="font-semibold text-emerald-800">{ok ? formatWon(teacherEarns(won)) : "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-600">VirtuosoConnect fee ({feePercent}%)</dt>
                  <dd>{ok ? formatWon(platformFee(won)) : "—"}</dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>
      <button className="btn-press rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">Save prices</button>
    </form>
  );
}
