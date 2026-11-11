"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// Every action is re-checked in the database: these functions and the
// credit_ledger insert policy only work for admins.

export async function assignRequest(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_critique_request", {
    p_request_id: String(formData.get("request_id")),
    p_instructor_id: String(formData.get("instructor_id")),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

export async function setRole(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_user_role", {
    p_user_id: String(formData.get("user_id")),
    p_role: String(formData.get("role")),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

export async function changeCredits(formData: FormData) {
  const amount = Number(formData.get("amount"));
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 50) {
    throw new Error("Enter a whole number of credits between -50 and 50 (not 0).");
  }
  const supabase = await createClient();
  const { error } = await supabase.from("credit_ledger").insert({
    user_id: String(formData.get("user_id")),
    delta: amount,
    reason: amount > 0 ? "grant" : "revoke",
    note: String(formData.get("note") ?? "").trim() || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}
