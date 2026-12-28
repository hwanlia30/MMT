"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { newPasswordProblem } from "@/lib/passwords";
import { inviteGuardian } from "@/lib/notify";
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
  const given = formData.get("role");
  const role = given === "instructor" ? "instructor" : given === "parent" ? "parent" : "student";
  const signupPage = role === "instructor" ? "/signup/teacher" : role === "parent" ? "/signup/parent" : "/signup/student";
  const problem = newPasswordProblem(formData);
  if (problem) loginError(signupPage, problem);
  const origin = (await headers()).get("origin") ?? "";
  const email = String(formData.get("email") ?? "").trim();
  const displayName = String(formData.get("display_name") ?? "");

  // Students under 18 name a parent or guardian, who is invited to link a
  // parent account.
  const isMinor = role === "student" && formData.get("is_minor") === "yes";
  const guardianEmail = isMinor ? String(formData.get("guardian_email") ?? "").trim().toLowerCase() : "";
  if (isMinor && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(guardianEmail)) loginError(signupPage, "Enter your parent or guardian's email.");
  if (isMinor && guardianEmail === email.toLowerCase()) loginError(signupPage, "Enter your parent or guardian's email (not your own).");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password: String(formData.get("password")),
    options: {
      // Read by the handle_new_user() trigger to create the profile.
      data: { role, display_name: displayName, ...(isMinor ? { is_minor: true, guardian_email: guardianEmail } : {}) },
      emailRedirectTo: `${origin}/auth/confirm`,
    },
  });
  if (error) loginError(signupPage, error.message);
  if (isMinor && data.user) after(() => inviteGuardian(guardianEmail, displayName));

  // With email confirmation on (Supabase's default) there is no session yet.
  if (!data.session) redirect("/login?message=Check your email to confirm your account.");
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
