"use server";

import { revalidatePath } from "next/cache";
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
