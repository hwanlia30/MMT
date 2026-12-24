import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Only paths inside this site, so a link can't send people elsewhere.
function safeNext(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : "/";
}

// Landing page for links in Supabase emails (sign-up confirmation, password
// reset). Signs the person in, then follows `next`.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = type === "recovery" ? "/reset-password" : safeNext(searchParams.get("next"));

  const supabase = await createClient();
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
      : { error: new Error("Missing confirmation code") };

  if (error) {
    if (next === "/reset-password") {
      return NextResponse.redirect(
        `${origin}/forgot-password?error=${encodeURIComponent("This reset link has expired")}`,
      );
    }
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent("Confirmation link is invalid or expired.")}`,
    );
  }
  return NextResponse.redirect(`${origin}${next}`);
}
