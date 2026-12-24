"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { newPasswordProblem } from "@/lib/passwords";
import { createClient } from "@/lib/supabase/server";

const SENT = "If that email has an account, a reset link is on its way.";

// Always the same answer, so the page can't reveal who has an account.
export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (email) {
    const origin = (await headers()).get("origin") ?? "";
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/auth/confirm?next=/reset-password`,
    });
  }
  redirect(`/forgot-password?message=${encodeURIComponent(SENT)}`);
}

// Signed in by the email link: set the new password.
export async function updatePassword(formData: FormData) {
  const problem = newPasswordProblem(formData);
  if (problem) redirect(`/reset-password?error=${encodeURIComponent(problem)}`);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/forgot-password?error=${encodeURIComponent("This reset link has expired")}`);

  const { error } = await supabase.auth.updateUser({ password: String(formData.get("password")) });
  if (error) redirect(`/reset-password?error=${encodeURIComponent(error.message)}`);
  redirect("/reset-password?done=1");
}
