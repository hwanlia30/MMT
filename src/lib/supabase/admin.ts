import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./env";

// Server-only client with the Supabase secret key, which skips row level
// security. Used only for the translation cache. Returns null without the key.
// Locally: `npx supabase status` → "Secret" key. Hosted: Project Settings → API Keys.
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key || !supabaseUrl || typeof window !== "undefined") return null;
  return createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
