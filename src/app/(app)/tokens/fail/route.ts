import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/server";

// Toss sends the student here when the payment is cancelled or fails.
export async function GET(request: NextRequest) {
  const orderId = request.nextUrl.searchParams.get("orderId");
  const code = request.nextUrl.searchParams.get("code");
  const { profile } = await getCurrentUser();
  const admin = createAdminClient();
  if (orderId && profile && admin) {
    await admin.from("token_orders").update({ status: "failed" }).eq("order_id", orderId).eq("user_id", profile.id).eq("status", "pending");
  }
  const url = new URL("/tokens", request.url);
  url.searchParams.set(
    "error",
    code === "PAY_PROCESS_CANCELED" || code === "USER_CANCEL" ? "The payment was cancelled. Nothing was charged." : "The payment didn't go through. Nothing was charged.",
  );
  return NextResponse.redirect(url);
}
