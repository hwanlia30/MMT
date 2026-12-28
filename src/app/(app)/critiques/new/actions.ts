"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { notifyNewSubmission } from "@/lib/notify";
import { tokenError } from "@/lib/tokens";
import { createClient } from "@/lib/supabase/server";

export type SubmissionInput = {
  kind: "plan" | "trial";
  instrumentId: number;
  pieceId: number | null;
  movementId: number | null;
  pieceText: string;
  goal: string;
  specialRequest: string;
  targetSchools: string;
  auditionDate: string;
  focusTags: string[];
  videoPath: string;
  scorePath: string | null;
  durationSeconds: number;
  isAnonymous: boolean;
  instructorIds: string[];
};

// Called by the form after the files have finished uploading. All checks
// (role, file ownership, credits, trial rules) happen in submit_critique_request().
export async function createCritiqueRequest(input: SubmissionInput): Promise<{ error: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_critique_request", {
    p_kind: input.kind,
    p_instrument_id: input.instrumentId,
    p_piece_id: input.pieceId,
    p_movement_id: input.movementId,
    p_piece_text: input.pieceText,
    p_goal: input.goal,
    p_special_request: input.specialRequest,
    p_target_schools: input.targetSchools,
    p_audition_date: input.auditionDate || null,
    p_focus_tags: input.focusTags,
    p_video_path: input.videoPath,
    p_score_path: input.scorePath,
    p_duration_seconds: input.durationSeconds,
    p_is_anonymous: input.isAnonymous,
    p_instructor_ids: input.instructorIds,
  });

  if (error) return { error: tokenError(error.message) };
  after(() => notifyNewSubmission(data as string));
  redirect(`/submissions/${data}?sent=1`);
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
