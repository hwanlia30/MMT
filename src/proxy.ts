import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Skip static files, images and videos (the landing page shows them signed
  // out), and the scheduled-jobs endpoint, which checks its own secret.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/cron$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4|webm)$).*)"],
};
