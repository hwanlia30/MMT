import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Receives active Studio seconds from the browser. A plain endpoint (not a
// server action) so the browser can still deliver it while a tab closes.
export async function POST(request: NextRequest, { params }: RouteContext<"/critiques/[id]/studio/time">) {
  const { id } = await params;
  const { seconds } = (await request.json().catch(() => ({}))) as { seconds?: unknown };
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
    return new Response(null, { status: 400 });
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_studio_time", { p_request_id: id, p_seconds: Math.round(seconds) });
  return new Response(null, { status: error ? 403 : 204 });
}
