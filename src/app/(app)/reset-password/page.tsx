import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { StatusMessages } from "@/components/auth/AuthForms";
import { NewPasswordFields } from "@/components/auth/NewPasswordFields";
import { getCurrentUser } from "@/lib/supabase/server";
import { updatePassword } from "../forgot-password/actions";

// Opened from the reset email: the link signs the person in, then they set a
// new password here.
export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <div className="mx-auto max-w-sm space-y-6 py-6">
      <Suspense>
        <ResetForm searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ResetForm({ searchParams }: Pick<PageProps<"/reset-password">, "searchParams">) {
  const t = await getT();
  const [{ profile }, params] = await Promise.all([getCurrentUser(), searchParams]);
  if (!profile) redirect(`/forgot-password?error=${encodeURIComponent("This reset link has expired")}`);

  if (params.done) {
    return (
      <div className="space-y-4 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight">{t("Password changed")}</h1>
        <p className="text-zinc-600">{t("You're signed in with your new password.")}</p>
        <Link href="/" className="btn-press inline-block rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700">
          {t("Go to home")}
        </Link>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-center text-3xl font-extrabold tracking-tight">{t("Set a new password")}</h1>
      <StatusMessages searchParams={searchParams} />
      <form action={updatePassword} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <NewPasswordFields label="New password" />
        <button className="btn-press w-full rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700">
          {t("Save new password")}
        </button>
      </form>
    </>
  );
}
