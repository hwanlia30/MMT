import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { signIn, signUp } from "./actions";

const input = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";
const button =
  "w-full rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="space-y-6">
      {!hasSupabaseEnv && <SetupNotice />}
      <Suspense>
        <StatusMessages searchParams={searchParams} />
      </Suspense>

      <div className="grid gap-8 md:grid-cols-2">
        <form action={signIn} className="space-y-3 rounded-lg border border-zinc-200 bg-white p-6">
          <h2 className="text-lg font-semibold">Sign in</h2>
          <input name="email" type="email" placeholder="Email" required className={input} />
          <input name="password" type="password" placeholder="Password" required className={input} />
          <button className={button}>Sign in</button>
        </form>

        <form action={signUp} className="space-y-3 rounded-lg border border-zinc-200 bg-white p-6">
          <h2 className="text-lg font-semibold">Create an account</h2>
          <input name="display_name" placeholder="Name" className={input} />
          <input name="email" type="email" placeholder="Email" required className={input} />
          <input
            name="password"
            type="password"
            placeholder="Password (min. 6 characters)"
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
              <input type="radio" name="role" value="instructor" /> Instructor
            </label>
          </fieldset>
          <button className={button}>Sign up</button>
        </form>
      </div>
    </div>
  );
}

// Shows the ?error= / ?message= set by the sign-in and sign-up actions.
async function StatusMessages({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { error, message } = await searchParams;
  return (
    <>
      {error && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{String(error)}</p>
      )}
      {message && (
        <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{String(message)}</p>
      )}
    </>
  );
}
