"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { newPasswordProblem } from "@/lib/passwords";
import { createClient } from "@/lib/supabase/server";

// Errors go back to the page the form was on: /login, or the role's sign-up page.
function loginError(page: string, message: string): never {
  redirect(`${page}?error=${encodeURIComponent(message)}`);
}

// Only paths inside this site, so a link can't send people elsewhere.
function safeNext(value: FormDataEntryValue | null) {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export async function signIn(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email")),
    password: String(formData.get("password")),
  });
  if (error) loginError("/login", error.message);
  redirect(safeNext(formData.get("next")));
}

export async function signUp(formData: FormData) {
  const role = formData.get("role") === "instructor" ? "instructor" : "student";
  const signupPage = role === "instructor" ? "/signup/teacher" : "/signup/student";
  const problem = newPasswordProblem(formData);
  if (problem) loginError(signupPage, problem);
  const origin = (await headers()).get("origin") ?? "";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: String(formData.get("email")),
    password: String(formData.get("password")),
    options: {
      // Read by the handle_new_user() trigger to create the profile.
      data: { role, display_name: String(formData.get("display_name") ?? "") },
      emailRedirectTo: `${origin}/auth/confirm`,
    },
  });
  if (error) loginError(signupPage, error.message);

  // With email confirmation on (Supabase's default) there is no session yet.
  if (!data.session) redirect("/login?message=Check your email to confirm your account.");
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
