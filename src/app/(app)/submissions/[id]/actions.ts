"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { notifyNewRequest, notifyParentOffsite } from "@/lib/notify";
import { tokenError } from "@/lib/tokens";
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

// After a critique: continue in the app (chat), outside the app (the
// teacher's contact is shared, if they accept), or try another teacher.
export async function chooseHowToContinue(requestId: string, choice: "chat" | "outside" | "switch") {
  const supabase = await createClient();
  const { error } = await supabase.rpc("choose_how_to_continue", { p_request_id: requestId, p_choice: choice });
  revalidatePath("/submissions/[id]", "page");
  if (error || choice !== "outside") return { error: error?.message ?? null, contact: null };
  // Under 18: ask the parent (or invite them if they have no account yet).
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims.sub;
  const { data: profile } = me ? await supabase.from("profiles").select("is_minor").eq("id", me).single() : { data: null };
  if (profile?.is_minor) {
    const { data: req } = await supabase
      .from("critique_requests")
      .select("instructor:profiles!critique_requests_instructor_id_fkey(display_name)")
      .eq("id", requestId)
      .single<{ instructor: { display_name: string | null } | null }>();
    after(() => notifyParentOffsite(me!, req?.instructor?.display_name ?? "your teacher"));
    return { error: null, contact: null };
  }
  // The teacher's contact, now that the student chose "outside".
  const { data: r } = await supabase.from("critique_requests").select("instructor_id").eq("id", requestId).single();
  const { data } = r?.instructor_id
    ? await supabase.rpc("offsite_contact", { p_instructor_id: r.instructor_id }).maybeSingle<{ contact_kind: string; contact_value: string }>()
    : { data: null };
  return { error: null, contact: data ? { kind: data.contact_kind, value: data.contact_value } : null };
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
  if (error) back("error", tokenError(error.message));
  after(() => notifyNewRequest(data as string));
  revalidatePath("/submissions/[id]", "page");
  back("message", "Sent to the new teacher. Their critique is due within 5 business days.");
}
