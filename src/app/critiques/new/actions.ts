"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SubmissionInput = {
  pieceId: number;
  movementId: number | null;
  focusAreas: string[];
  targetSchool: string;
  auditionDate: string;
  notes: string;
  videoPath: string;
  scorePath: string;
  durationSeconds: number;
};

// Called by the form after both files have finished uploading. All checks
// (role, file ownership, credits) happen inside submit_critique_request().
export async function createCritiqueRequest(input: SubmissionInput): Promise<{ error: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_critique_request", {
    p_piece_id: input.pieceId,
    p_movement_id: input.movementId,
    p_focus_areas: input.focusAreas,
    p_target_school: input.targetSchool,
    p_audition_date: input.auditionDate || null,
    p_student_notes: input.notes,
    p_video_path: input.videoPath,
    p_score_path: input.scorePath,
    p_duration_seconds: input.durationSeconds,
  });

  if (error) return { error: error.message };
  redirect("/critiques?submitted=1");
}
