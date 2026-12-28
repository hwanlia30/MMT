import Link from "next/link";
import { MinorFields } from "./MinorFields";
import { getT } from "@/lib/i18n/server";
import { redirect } from "next/navigation";
import { signIn, signUp } from "@/app/(app)/login/actions";
import { getCurrentUser } from "@/lib/supabase/server";
import { NewPasswordFields } from "./NewPasswordFields";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const input =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-sm focus:border-zinc-900 focus:outline-none";
const button = "btn-press w-full rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700";
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

// Signed-in people have nothing to do on the sign-in and sign-up pages.
export async function RedirectIfSignedIn() {
  const { profile } = await getCurrentUser();
  if (profile) redirect("/");
  return null;
}

// Shows the ?error= / ?message= set by the sign-in and sign-up actions.
export async function StatusMessages({ searchParams }: { searchParams: SearchParams }) {
  const t = await getT();
  const params = await searchParams;
  const error = one(params.error);
  const message = one(params.message);
  return (
    <>
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{t(error)}</p>}
      {message && <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{t(message)}</p>}
    </>
  );
}

// Where to go after signing in (set when a signed-out visitor opened a page).
export async function NextField({ searchParams }: { searchParams: SearchParams }) {
  const next = one((await searchParams).next);
  return next ? <input type="hidden" name="next" value={next} /> : null;
}

export async function SignInForm({ nextField }: { nextField: React.ReactNode }) {
  const t = await getT();
  return (
    <form action={signIn} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
      {nextField}
      <input name="email" type="email" placeholder={t("Email")} aria-label={t("Email")} autoComplete="email" required className={input} />
      <input
        name="password"
        type="password"
        placeholder={t("Password")}
        aria-label={t("Password")}
        autoComplete="current-password"
        required
        className={input}
      />
      <p className="text-right text-sm">
        <Link href="/forgot-password" className="text-zinc-600 underline hover:text-zinc-900">
          {t("Forgot your password?")}
        </Link>
      </p>
      <button className={button}>{t("Sign in")}</button>
      <p className="text-center text-sm text-zinc-600">
        {t("New here?")}{" "}
        <Link href="/signup" className="font-medium text-zinc-900 underline">
          {t("Create an account")}
        </Link>
      </p>
    </form>
  );
}

// The role is fixed by the page (student, teacher or parent sign-up).
export async function SignUpForm({ role, email }: { role: "student" | "instructor" | "parent"; email?: string }) {
  const t = await getT();
  return (
    <form action={signUp} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
      <input type="hidden" name="role" value={role} />
      <input name="display_name" placeholder={t("Name")} aria-label={t("Name")} autoComplete="name" className={input} />
      <input name="email" type="email" defaultValue={email} placeholder={t("Email")} aria-label={t("Email")} autoComplete="email" required className={input} />
      <NewPasswordFields />
      {role === "student" && <MinorFields inputClass={input} />}
      <button className={button}>
        {role === "instructor" ? t("Create teacher account") : role === "parent" ? t("Create parent account") : t("Create student account")}
      </button>
      <p className="text-center text-sm text-zinc-600">
        {t("Already have an account?")}{" "}
        <Link href="/login" className="font-medium text-zinc-900 underline">
          {t("Sign in")}
        </Link>
      </p>
    </form>
  );
}
