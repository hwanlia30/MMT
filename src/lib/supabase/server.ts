import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { supabaseKey, supabaseUrl } from "./env";

// Supabase client for Server Components, Server Functions and Route Handlers.
export async function createClient() {
  const cookieStore = await cookies();
  // Supabase's auth client reads the clock (Date.now) to check session expiry.
  // With Cache Components, that read must be marked as request-time work.
  await io();

  return createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Components can't set cookies; src/proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

export type Profile = {
  id: string;
  role: "student" | "instructor" | "admin" | "parent";
  display_name: string | null;
};

// Returns the logged-in user and their profile, or nulls when logged out.
export async function getCurrentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return { email: null, profile: null };

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, display_name")
    .eq("id", userId)
    .single<Profile>();

  return { email: (data.claims.email as string | undefined) ?? null, profile };
}
