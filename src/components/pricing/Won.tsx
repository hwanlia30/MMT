"use client";

import { useT } from "@/lib/i18n/client";
import { approx, type Fx } from "@/lib/currency";
import { formatWon } from "@/lib/pricing";

// A won price, with the student's currency first when it isn't won:
// "≈ $21 (charged as ₩29,000)". `short` drops "charged as" (for lists).
export function Won({ won, fx, short = false }: { won: number; fx?: Fx; short?: boolean }) {
  const t = useT();
  const local = approx(won, fx ?? null, t.locale);
  if (!local) return <>{formatWon(won)}</>;
  return (
    <>
      {local}{" "}
      <span className="text-zinc-500">({short ? formatWon(won) : t("charged as {won}", { won: formatWon(won) })})</span>
    </>
  );
}
