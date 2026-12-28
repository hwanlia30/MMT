// Toss Payments, server side. The secret key (TOSS_SECRET_KEY) never leaves
// the server.
const API = "https://api.tosspayments.com";

export const tossClientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY ?? "";
export const hasToss = !!tossClientKey && !!process.env.TOSS_SECRET_KEY;

export type TossPayment = { paymentKey: string; orderId: string; status: string; totalAmount: number; method?: string };

// Confirms a payment the widget took. Toss only charges once this succeeds.
export async function confirmTossPayment(paymentKey: string, orderId: string, amount: number) {
  const secret = process.env.TOSS_SECRET_KEY;
  if (!secret) return { ok: false as const, message: "Payments aren't set up." };
  try {
    const res = await fetch(`${API}/v1/payments/confirm`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${secret}:`).toString("base64")}`,
        "Content-Type": "application/json",
        // Retrying with the same key never confirms twice.
        "Idempotency-Key": `confirm-${orderId}`,
      },
      body: JSON.stringify({ paymentKey, orderId, amount }),
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok) return { ok: false as const, message: String(data?.message ?? "The payment could not be confirmed."), code: String(data?.code ?? "") };
    return { ok: true as const, payment: data as TossPayment };
  } catch {
    return { ok: false as const, message: "Could not reach Toss Payments. Please try again." };
  }
}
