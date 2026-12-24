"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// Users edit only these columns of their own profile (the database grants no others).
export async function updateProfile(formData: FormData) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return;
  const role = String(formData.get("role"));
  const patch: Record<string, unknown> = { display_name: String(formData.get("display_name") ?? "").trim() || null };
  if (role === "instructor") {
    patch.instrument_ids = formData.getAll("instrument_ids").map(Number).filter(Number.isInteger);
    patch.background = String(formData.get("background") ?? "").trim() || null;
    patch.sample_critique = String(formData.get("sample_critique") ?? "").trim() || null;
  }
  if (role === "student") patch.musician_type = String(formData.get("musician_type") ?? "") || null;
  const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
  if (error) throw new Error(error.message);
  revalidatePath("/account");
}
