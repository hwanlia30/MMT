"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DOC_BUCKET } from "@/lib/verification";
import { runJobs } from "@/lib/jobs";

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

// Whether a student is under 18 (they set it themselves at sign-up).
export async function setMinor(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_minor", {
    p_user_id: String(formData.get("user_id")),
    p_minor: formData.get("minor") === "true",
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

// Back to the admin page with a message at the top.
function back(anchor: string, kind: "error" | "message", text: string): never {
  redirect(`/admin?${kind}=${encodeURIComponent(text)}${anchor}`);
}

// Verification: the database checks the caller is an admin, that a reason is
// given to reject and that identity was checked to approve. The proof
// document is deleted once a decision is made.
export async function decideVerification(formData: FormData) {
  const approve = formData.get("decision") === "approve";
  const date = (k: string) => (formData.get(k) === "on" ? String(formData.get(`${k}_on`) || new Date().toISOString().slice(0, 10)) : null);
  const supabase = await createClient();
  const { data: path, error } = await supabase.rpc("decide_verification", {
    p_id: String(formData.get("id")),
    p_approve: approve,
    p_reason: String(formData.get("reason") ?? "").trim() || null,
    p_identity_checked_on: date("identity"),
    p_child_safety_checked_on: date("child_safety"),
  });
  if (error) back("#verification", "error", error.message);
  if (path) await supabase.storage.from(DOC_BUCKET).remove([path as string]);
  revalidatePath("/admin");
  back("#verification", "message", approve ? "Approved. The badge shows now." : "Rejected. The teacher sees your reason.");
}

export async function removeVerification(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_verification", {
    p_id: String(formData.get("id")),
    p_reason: String(formData.get("reason") ?? ""),
  });
  if (error) back("#verified", "error", error.message);
  revalidatePath("/admin");
  back("#verified", "message", "Badge removed.");
}

function orchestraFields(formData: FormData) {
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  if (!get("name")) back("#orchestras", "error", "Enter the orchestra's name.");
  return { name: get("name").slice(0, 200), city: get("city").slice(0, 100) || null, country: get("country").slice(0, 100) || null };
}

export async function saveOrchestra(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const { error } = id
    ? await supabase.from("orchestras").update(orchestraFields(formData)).eq("id", Number(id))
    : await supabase.from("orchestras").insert(orchestraFields(formData));
  if (error) back("#orchestras", "error", error.code === "23505" ? "That orchestra is already on the list." : error.message);
  revalidatePath("/admin");
  back("#orchestras", "message", id ? "Orchestra saved." : "Orchestra added.");
}

export async function deleteOrchestra(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("orchestras").delete().eq("id", Number(formData.get("id")));
  if (error) back("#orchestras", "error", error.message);
  revalidatePath("/admin");
  back("#orchestras", "message", "Orchestra deleted.");
}

// The same jobs /api/cron runs, for the pilot (no scheduler needed).
export async function runScheduledJobs() {
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) back("#verified", "error", "Admins only.");
  const result = await runJobs();
  if (!result.ok) back("#verified", "error", result.error);
  revalidatePath("/admin");
  back("#verified", "message", `Scheduled jobs ran: ${JSON.stringify(result)}`);
}
