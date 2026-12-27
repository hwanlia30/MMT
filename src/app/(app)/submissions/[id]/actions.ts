"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { notifyNewRequest } from "@/lib/notify";
import { createClient } from "@/lib/supabase/server";

export async function rateCritique(requestId: string, rating: number, comment: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("rate_critique", {
    p_request_id: requestId,
    p_rating: rating,
    p_comment: comment,
  });
  revalidatePath("/submissions/[id]", "page");
  return { error: error?.message ?? null };
}

// Keeps the teacher: uses tokens and records a match; the teacher then sees
// the student's name and email.
export async function continueWithTeacher(requestId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("continue_with_teacher", { p_request_id: requestId });
  revalidatePath("/submissions/[id]", "page");
  return { error: error?.message ?? null };
}

// "Not for me": records that the student wants to try another teacher.
export async function declineTeacher(requestId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_teacher", { p_request_id: requestId });
  revalidatePath("/submissions/[id]", "page");
  return { error: error?.message ?? null };
}

// After a missed deadline: send the same recording to another teacher. The
// database checks the request was missed, the teacher teaches this
// instrument and the student has enough tokens.
export async function resendToTeacher(formData: FormData) {
  const requestId = String(formData.get("request_id"));
  const instructorId = String(formData.get("instructor_id") ?? "");
  const supabase = await createClient();
  const { data: req } = await supabase.from("critique_requests").select("submission_id").eq("id", requestId).maybeSingle();
  const back = (kind: string, text: string): never =>
    redirect(`/submissions/${req?.submission_id ?? ""}?${kind}=${encodeURIComponent(text)}`);
  if (!req) redirect("/critiques");
  if (!instructorId) back("error", "Choose a teacher.");
  const { data, error } = await supabase.rpc("resend_to_teacher", { p_request_id: requestId, p_instructor_id: instructorId });
  if (error) back("error", error.message);
  after(() => notifyNewRequest(data as string));
  revalidatePath("/submissions/[id]", "page");
  back("message", "Sent to the new teacher. Their critique is due within 5 business days.");
}
