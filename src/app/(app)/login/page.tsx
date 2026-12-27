import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { NextField, RedirectIfSignedIn, SignInForm, StatusMessages } from "@/components/auth/AuthForms";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";

// Sign-in only. New accounts start at /signup.
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const t = await getT();
  return (
    <div className="mx-auto max-w-sm space-y-6 py-6">
      {!hasSupabaseEnv && <SetupNotice />}
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <h1 className="text-center text-3xl font-extrabold tracking-tight">{t("Sign in")}</h1>
      <Suspense>
        <StatusMessages searchParams={searchParams} />
      </Suspense>
      <SignInForm
        nextField={
          <Suspense>
            <NextField searchParams={searchParams} />
          </Suspense>
        }
      />
    </div>
  );
}
