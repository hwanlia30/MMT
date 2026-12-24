"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type LibraryInput = {
  instrumentId: number;
  pieceId: number | null;
  movementId: number | null;
  pieceText: string;
  title: string;
  explanation: string;
  videoPath: string;
  durationSeconds: number;
  rightsConfirmed: boolean;
  chapters: { in_ms: number; out_ms: number; title: string; note: string }[];
};

// Checks (teacher, own upload, rights confirmed) run in submit_library_video().
export async function submitLibraryVideo(input: LibraryInput): Promise<{ error: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_library_video", {
    p_instrument_id: input.instrumentId,
    p_piece_id: input.pieceId,
    p_movement_id: input.movementId,
    p_piece_text: input.pieceText,
    p_title: input.title,
    p_explanation: input.explanation,
    p_video_path: input.videoPath,
    p_duration_seconds: input.durationSeconds,
    p_rights_confirmed: input.rightsConfirmed,
    p_chapters: input.chapters,
  });
  if (error) return { error: error.message };
  redirect("/library/mine?submitted=1");
}

export async function setHidden(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_library_video_hidden", {
    p_id: String(formData.get("id")),
    p_hidden: formData.get("hidden") === "true",
  });
  if (error) throw new Error(error.message);
  revalidatePath("/library/mine");
}
