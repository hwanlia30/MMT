import { NextResponse, type NextRequest } from "next/server";
import { packById } from "@/lib/tokens";
import { confirmTossPayment } from "@/lib/toss";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/server";

// Toss sends the student here after the widget takes payment, with
// paymentKey, orderId and amount. Nothing is trusted from the browser: the
// amount must match the saved order and its pack, Toss must confirm it with
// our secret key, and only then are tokens added (once per paymentKey).
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const back = (kind: "message" | "error", text: string) => {
    const url = new URL("/tokens", request.url);
    url.searchParams.set(kind, text);
    return NextResponse.redirect(url);
  };
  const paymentKey = params.get("paymentKey") ?? "";
  const orderId = params.get("orderId") ?? "";
  const amount = Number(params.get("amount"));
  if (!paymentKey || !orderId || !Number.isInteger(amount)) return back("error", "The payment details are missing.");

  const { profile } = await getCurrentUser();
  if (!profile) return NextResponse.redirect(new URL("/login", request.url));
  const admin = createAdminClient();
  if (!admin) return back("error", "Payments aren't set up yet.");

  const { data: order } = await admin.from("token_orders").select("*").eq("order_id", orderId).maybeSingle();
  if (!order || order.user_id !== profile.id) return back("error", "This order was not found.");
  if (order.status === "paid") return back("message", "This payment is already in your account.");
  const pack = packById(order.pack_id);
  if (!pack || amount !== order.amount_won || amount !== pack.won) {
    await admin.from("token_orders").update({ status: "failed" }).eq("order_id", orderId).eq("status", "pending");
    return back("error", "The amount doesn't match the pack, so nothing was charged.");
  }

  const result = await confirmTossPayment(paymentKey, orderId, amount);
  if (!result.ok) {
    await admin.from("token_orders").update({ status: "failed" }).eq("order_id", orderId).eq("status", "pending");
    return back("error", "The payment could not be confirmed, so nothing was charged.");
  }
  const p = result.payment;
  if (p.status !== "DONE" || p.orderId !== orderId || p.totalAmount !== amount) {
    return back("error", "The payment could not be confirmed, so nothing was charged.");
  }

  const { error } = await admin.rpc("complete_token_order", { p_order_id: orderId, p_payment_key: p.paymentKey, p_method: p.method ?? "" });
  if (error) {
    // Paid but not recorded: keep the order pending so an admin can see it.
    console.error("Token order not recorded:", orderId, error.message);
    return back("error", "Your payment went through but the tokens weren't added. Please contact the VirtuosoConnect team with your order ID.");
  }
  return back("message", "Payment complete. Your tokens are in your account.");
}
