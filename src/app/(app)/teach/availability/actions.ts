"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { MAX_BUSY_NOTE, todayKst } from "@/lib/busy";
import { createClient } from "@/lib/supabase/server";

const PAGE = "/teach/availability";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function back(kind: "error" | "message", text: string): never {
  redirect(`${PAGE}?${kind}=${encodeURIComponent(text)}`);
}

export async function addBusyDates(formData: FormData) {
  const from = String(formData.get("starts_on") ?? "");
  const to = String(formData.get("ends_on") ?? "") || from;
  const note = String(formData.get("note") ?? "").trim();

  if (!DAY.test(from) || !DAY.test(to)) back("error", "Pick a From date.");
  if (to < from) back("error", "The To date can't be before the From date.");
  if (to < todayKst()) back("error", "Those dates have already passed.");
  if (note.length > MAX_BUSY_NOTE) back("error", `Keep the note under ${MAX_BUSY_NOTE} characters.`);

  const supabase = await createClient();
  // Row Level Security makes sure only teachers can add, and only their own.
  const { error } = await supabase.from("instructor_busy_dates").insert({ starts_on: from, ends_on: to, note: note || null });
  if (error) back("error", "Could not save those dates. Only teacher accounts can add busy dates.");
  revalidatePath(PAGE);
  back("message", "Busy dates added.");
}

export async function removeBusyDates(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("instructor_busy_dates").delete().eq("id", String(formData.get("id")));
  if (error) back("error", "Could not remove those dates.");
  revalidatePath(PAGE);
  back("message", "Busy dates removed.");
}
