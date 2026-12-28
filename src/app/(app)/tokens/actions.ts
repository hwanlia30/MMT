"use server";

import { randomBytes } from "node:crypto";
import { packById, packTokens } from "@/lib/tokens";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/server";

// Starts a purchase: saves an order for the chosen pack with the price from
// src/lib/tokens.ts. The widget then takes payment for exactly this order.
export async function createTokenOrder(packId: string) {
  const { profile } = await getCurrentUser();
  if (!profile || profile.role !== "student") return { error: "Only students can buy tokens." };
  const pack = packById(packId);
  if (!pack) return { error: "Choose a token pack." };
  const admin = createAdminClient();
  if (!admin) return { error: "Payments aren't set up yet." };
  const orderId = `vc-${Date.now().toString(36)}-${randomBytes(6).toString("hex")}`;
  const { error } = await admin.from("token_orders").insert({
    order_id: orderId,
    user_id: profile.id,
    pack_id: pack.id,
    amount_won: pack.won,
    tokens: packTokens(pack),
  });
  if (error) return { error: "Could not start the payment. Please try again." };
  return { error: null, orderId, amount: pack.won, tokens: packTokens(pack) };
}
