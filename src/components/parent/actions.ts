"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// A parent approves or declines their child continuing outside the app.
export async function answerOffsite(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("answer_offsite_request", {
    p_match_id: Number(formData.get("match")),
    p_approve: formData.get("approve") === "yes",
  });
  revalidatePath("/");
  redirect(error ? `/?error=${encodeURIComponent("Could not save your answer. Please try again.")}` : "/?message=Saved.");
}
