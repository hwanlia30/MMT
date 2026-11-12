"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SubmissionInput = {
  instrumentId: number;
  pieceId: number | null;
  movementId: number | null;
  pieceText: string;
  targetSchools: string;
  auditionDate: string;
  focusTags: string[];
  question: string;
  videoPath: string;
  scorePath: string | null;
  durationSeconds: number;
  instructorId: string | null;
};

// Called by the form after the files have finished uploading. All checks
// (role, file ownership, credits) happen inside submit_critique_request().
export async function createCritiqueRequest(input: SubmissionInput): Promise<{ error: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_critique_request", {
    p_instrument_id: input.instrumentId,
    p_piece_id: input.pieceId,
    p_movement_id: input.movementId,
    p_piece_text: input.pieceText,
    p_target_schools: input.targetSchools,
    p_audition_date: input.auditionDate,
    p_focus_tags: input.focusTags,
    p_question: input.question,
    p_video_path: input.videoPath,
    p_score_path: input.scorePath,
    p_duration_seconds: input.durationSeconds,
    p_instructor_id: input.instructorId,
  });

  if (error) return { error: error.message };
  redirect("/critiques?submitted=1");
}

// Records that the student accepted the current privacy notice. Uploads are
// refused by the database until this exists.
export async function acceptPrivacyNotice(version: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return { error: "Not signed in" };
  const { error } = await supabase
    .from("privacy_consents")
    .upsert({ user_id: userId, version }, { onConflict: "user_id,version", ignoreDuplicates: true });
  return { error: error?.message ?? null };
}
