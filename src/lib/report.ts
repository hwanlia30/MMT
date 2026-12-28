"use server";

import { createClient } from "@/lib/supabase/server";

export type ReportTarget = "critique" | "library_video" | "instructor" | "student" | "message";

// Anyone signed in can report a critique, library video, teacher, student or
// chat message;
// an admin reviews every report (PRD: reports and safety).
export async function submitReport(targetType: ReportTarget, targetId: string, reason: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return { error: "Sign in to report a problem." };
  const { error } = await supabase
    .from("reports")
    .insert({ reporter_id: userId, target_type: targetType, target_id: targetId, reason: reason.trim() });
  return { error: error?.message ?? null };
}
