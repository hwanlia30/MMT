import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { RedirectIfSignedIn, SignUpForm, StatusMessages } from "@/components/auth/AuthForms";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";

// A sign-up page for one role: why people join, then the form.
export async function SignupLanding({
  role,
  title,
  intro,
  points,
  searchParams,
}: {
  role: "student" | "instructor" | "parent";
  title: string;
  intro: string;
  points: string[];
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = await getT();
  return (
    <div className="grid gap-10 py-6 md:grid-cols-2 md:items-start">
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <div className="space-y-4">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t(title)}</h1>
        <p className="text-zinc-600">{t(intro)}</p>
        <ul className="space-y-2 text-sm text-zinc-800">
          {points.map((p) => (
            <li key={p} className="flex gap-2">
              <span aria-hidden className="text-amber-700">
                —
              </span>
              {t(p)}
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-4">
        {!hasSupabaseEnv && <SetupNotice />}
        <Suspense>
          <StatusMessages searchParams={searchParams} />
        </Suspense>
        <SignUpForm role={role} email={typeof (await searchParams).email === "string" ? ((await searchParams).email as string) : undefined} />
      </div>
    </div>
  );
}
