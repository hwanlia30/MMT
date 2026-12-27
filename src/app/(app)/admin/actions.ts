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
  // 1 token = ₩100, so 20,000 tokens is ₩2,000,000.
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 20000) {
    throw new Error("Enter a whole number of tokens between -20,000 and 20,000 (not 0).");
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

export async function setSuspended(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_user_suspended", {
    p_user_id: String(formData.get("user_id")),
    p_suspended: formData.get("suspended") === "true",
  });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

// Approve, reject (with a reason for the teacher) or hide a library video.
export async function reviewLibraryVideo(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_library_video", {
    p_id: String(formData.get("id")),
    p_status: String(formData.get("status")),
    p_note: String(formData.get("note") ?? ""),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

// Records a report's outcome; removal and suspension take effect in the database.
export async function resolveReport(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("resolve_report", {
    p_id: Number(formData.get("id")),
    p_outcome: String(formData.get("outcome")),
    p_escalated: formData.get("escalated") === "on",
    p_note: String(formData.get("note") ?? ""),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}
