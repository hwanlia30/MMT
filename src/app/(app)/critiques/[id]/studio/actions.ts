"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { notifyDelivered } from "@/lib/notify";
import type { SegmentRow } from "@/lib/segments";
import { createClient } from "@/lib/supabase/server";

// All checks (assigned instructor, not yet delivered, valid segments) run in
// the database functions these call.

export async function openCritique(requestId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("open_critique", { p_request_id: requestId });
  return { error: error?.message ?? null };
}

export async function saveDraft(
  requestId: string,
  draft: { summary: string; topPriorityIds: string[]; segments: SegmentRow[] },
) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_critique_draft", {
    p_request_id: requestId,
    p_summary: draft.summary,
    p_top_priority_ids: draft.topPriorityIds,
    p_segments: draft.segments,
  });
  return error ? { error: error.message, savedAt: null } : { error: null, savedAt: data as string };
}

export async function submitCritique(requestId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_critique", { p_request_id: requestId });
  if (error) return { error: error.message };
  after(() => notifyDelivered(requestId));
  redirect("/critiques?delivered=1");
}

// Private links expire after an hour; the Studio asks for a fresh one when
// a video stops loading.
export async function mediaUrl(bucket: "performances" | "scores" | "demos", path: string) {
  const supabase = await createClient();
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
