"use client";

import { loadTossPayments, type TossPaymentsWidgets } from "@tosspayments/tosspayments-sdk";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { formatWon } from "@/lib/pricing";
import { TOKEN_PACKS, packTokens } from "@/lib/tokens";
import { createTokenOrder } from "./actions";

// The Toss Payments widget: choose a pack, pick a payment method, pay. Toss
// then sends the student to /tokens/success, where the server confirms it.
export function Checkout({ clientKey, customerKey, customerName }: { clientKey: string; customerKey: string; customerName: string }) {
  const t = useT();
  const [packId, setPackId] = useState(TOKEN_PACKS[0].id);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const widgets = useRef<TossPaymentsWidgets | null>(null);
  const pack = TOKEN_PACKS.find((p) => p.id === packId)!;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const toss = await loadTossPayments(clientKey);
        const w = toss.widgets({ customerKey });
        await w.setAmount({ currency: "KRW", value: TOKEN_PACKS[0].won });
        await Promise.all([
          w.renderPaymentMethods({ selector: "#toss-methods", variantKey: "DEFAULT" }),
          w.renderAgreement({ selector: "#toss-agreement", variantKey: "AGREEMENT" }),
        ]);
        if (!cancelled) {
          widgets.current = w;
          setReady(true);
        }
      } catch {
        if (!cancelled) setError(t("The payment form could not load. Please reload the page."));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientKey, customerKey, t]);

  async function choose(id: string) {
    setPackId(id);
    const next = TOKEN_PACKS.find((p) => p.id === id)!;
    await widgets.current?.setAmount({ currency: "KRW", value: next.won });
  }

  async function pay() {
    if (!widgets.current) return;
    setBusy(true);
    setError("");
    const order = await createTokenOrder(pack.id);
    if (order.error || !order.orderId) {
      setBusy(false);
      return setError(t(order.error ?? "Could not start the payment. Please try again."));
    }
    try {
      await widgets.current.setAmount({ currency: "KRW", value: order.amount });
      await widgets.current.requestPayment({
        orderId: order.orderId,
        orderName: `VirtuosoConnect ${order.tokens} tokens`,
        customerName: customerName || undefined,
        successUrl: `${window.location.origin}/tokens/success`,
        failUrl: `${window.location.origin}/tokens/fail`,
      });
    } catch {
      // Closing the payment window lands here; nothing was charged.
      setError(t("The payment was cancelled. Nothing was charged."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="sr-only">{t("Choose a token pack")}</legend>
        {TOKEN_PACKS.map((p) => (
          <label
            key={p.id}
            className={`flex cursor-pointer flex-col gap-1 rounded-xl border bg-white p-4 shadow-sm ${p.id === packId ? "border-zinc-900 ring-1 ring-zinc-900" : "border-zinc-200 hover:border-zinc-400"}`}
          >
            <input type="radio" name="pack" value={p.id} checked={p.id === packId} onChange={() => choose(p.id)} className="sr-only" />
            <span className="text-2xl font-bold">{t("{n} tokens", { n: packTokens(p).toLocaleString("en-US") })}</span>
            {p.bonus > 0 && (
              <span className="self-start rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                {t("{n} + {bonus} bonus", { n: p.tokens, bonus: p.bonus })}
              </span>
            )}
            <span className="text-sm text-zinc-600">{formatWon(p.won)}</span>
          </label>
        ))}
      </fieldset>
      <div id="toss-methods" className="rounded-xl border border-zinc-200 bg-white" />
      <div id="toss-agreement" />
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button
        type="button"
        disabled={!ready || busy}
        onClick={pay}
        className="btn-press w-full rounded-md bg-zinc-900 px-4 py-3 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-50"
      >
        {ready ? t("Pay {won}", { won: formatWon(pack.won) }) : t("Loading the payment form…")}
      </button>
    </div>
  );
}
