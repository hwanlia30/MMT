"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// Student withdraws a request before the instructor starts: the credit is
// restored, then the uploaded files are deleted.
export async function withdrawRequest(formData: FormData) {
  const requestId = String(formData.get("request_id"));
  const supabase = await createClient();

  const { data: request } = await supabase
    .from("critique_requests")
    .select("submissions(video_path, score_path)")
    .eq("id", requestId)
    .single<{ submissions: { video_path: string; score_path: string | null } }>();

  const { error } = await supabase.rpc("withdraw_critique_request", { p_request_id: requestId });
  if (error) throw new Error(error.message);

  if (request) {
    const { video_path, score_path } = request.submissions;
    await supabase.storage.from("performances").remove([video_path]);
    if (score_path) await supabase.storage.from("scores").remove([score_path]);
  }
  revalidatePath("/critiques");
  revalidatePath("/submissions/[id]", "page");
}
