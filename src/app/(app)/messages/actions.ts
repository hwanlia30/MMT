"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// Blocking stops both people from sending messages in their chat; the
// person who blocked can unblock.
export async function setBlocked(otherId: string, blocked: boolean) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const me = data?.claims.sub;
  if (!me) return { error: "Sign in first." };
  const { error } = blocked
    ? await supabase.from("user_blocks").upsert({ blocker_id: me, blocked_id: otherId }, { ignoreDuplicates: true })
    : await supabase.from("user_blocks").delete().eq("blocker_id", me).eq("blocked_id", otherId);
  revalidatePath("/messages");
  return { error: error ? "Could not change the block. Please try again." : null };
}

// Marks a chat as read and returns nothing; the header badge updates on the
// next page load.
export async function markRead(conversationId: string) {
  const supabase = await createClient();
  await supabase.rpc("mark_conversation_read", { p_conversation_id: conversationId });
}
