import { PRICE_TIERS, formatWon, priceFor, tokensFor, type TeacherPrices } from "@/lib/pricing";

// A teacher's three prices. `compact` is one line (for lists).
export function PriceList({ prices, compact = false }: { prices: TeacherPrices | null; compact?: boolean }) {
  if (!prices) return <p className="text-sm text-zinc-500">Prices not set yet</p>;
  if (compact) {
    return (
      <p className="text-sm text-zinc-700">
        {PRICE_TIERS.map((t) => `${t.minutes} min ${formatWon(priceFor(prices, t.minutes))}`).join(" · ")}
      </p>
    );
  }
  return (
    <dl className="grid grid-cols-3 gap-2 text-center">
      {PRICE_TIERS.map((t) => (
        <div key={t.minutes} className="rounded-lg border border-zinc-200 bg-white px-3 py-2">
          <dt className="text-xs text-zinc-500">Up to {t.minutes} min</dt>
          <dd className="font-semibold">{formatWon(priceFor(prices, t.minutes))}</dd>
          <dd className="text-xs text-zinc-500">{tokensFor(priceFor(prices, t.minutes))} tokens</dd>
        </div>
      ))}
    </dl>
  );
}
