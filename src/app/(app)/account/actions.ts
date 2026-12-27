"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PRICE_TIERS, priceProblem } from "@/lib/pricing";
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

// A teacher's three prices (the database checks the ranges again).
export async function savePrices(formData: FormData) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect("/login");
  const row: Record<string, number | string> = { instructor_id: userId, updated_at: new Date().toISOString() };
  for (const t of PRICE_TIERS) {
    const won = Number(formData.get(t.field));
    const problem = priceProblem(won, t.minutes);
    if (problem) redirect(`/account?error=${encodeURIComponent(`Up to ${t.minutes} minutes: ${problem}`)}`);
    row[t.field] = won;
  }
  const { error } = await supabase.from("teacher_prices").upsert(row, { onConflict: "instructor_id" });
  if (error) redirect(`/account?error=${encodeURIComponent("Could not save your prices. Only teachers can set prices.")}`);
  revalidatePath("/account");
  redirect(`/account?message=${encodeURIComponent("Prices saved.")}`);
}
