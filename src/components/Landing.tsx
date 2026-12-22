import Image from "next/image";
import { Suspense } from "react";
import { signIn, signUp } from "@/app/login/actions";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";

const input =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-sm focus:border-zinc-900 focus:outline-none";
const button = "w-full rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700";

// The signed-out front page: logo, name, and sign in / sign up. Everything
// else (library, musicians, critiques) needs an account.
export function Landing({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <div className="mx-auto max-w-3xl space-y-8 py-6">
      {!hasSupabaseEnv && <SetupNotice />}
      <div className="flex flex-col items-center gap-4 text-center">
        <Image src="/logo.svg" alt="VirtuosoConnect logo" width={96} height={96} priority unoptimized />
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Virtuoso Connect</h1>
        <p className="max-w-xl text-zinc-600">
          Find a teacher by watching them play and teach. Send a recording, get a critique pinned to the exact
          passage, and keep learning with the teacher who fits you.
        </p>
      </div>

      <Suspense>
        <StatusMessages searchParams={searchParams} />
      </Suspense>

      <div className="grid gap-6 md:grid-cols-2">
        <form action={signIn} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Sign in</h2>
          <Suspense>
            <NextField searchParams={searchParams} />
          </Suspense>
          <input name="email" type="email" placeholder="Email" autoComplete="email" required className={input} />
          <input
            name="password"
            type="password"
            placeholder="Password"
            autoComplete="current-password"
            required
            className={input}
          />
          <button className={button}>Sign in</button>
        </form>

        <form action={signUp} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Create a free account</h2>
          <p className="text-xs text-zinc-500">Free to look at every musician&apos;s portfolio.</p>
          <input name="display_name" placeholder="Name" autoComplete="name" className={input} />
          <input name="email" type="email" placeholder="Email" autoComplete="email" required className={input} />
          <input
            name="password"
            type="password"
            placeholder="Password (min. 6 characters)"
            autoComplete="new-password"
            minLength={6}
            required
            className={input}
          />
          <fieldset className="flex gap-4 text-sm">
            <legend className="mb-1 text-zinc-600">I am a…</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="role" value="student" defaultChecked /> Student
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="role" value="instructor" /> Teacher
            </label>
          </fieldset>
          <button className={button}>Sign up</button>
        </form>
      </div>
    </div>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

// Where to go after signing in (set when a signed-out visitor opened a page).
async function NextField({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const next = one((await searchParams).next);
  return next ? <input type="hidden" name="next" value={next} /> : null;
}

// Shows the ?error= / ?message= set by the sign-in and sign-up actions.
async function StatusMessages({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const error = one(params.error);
  const message = one(params.message);
  return (
    <>
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {message && <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    </>
  );
}
