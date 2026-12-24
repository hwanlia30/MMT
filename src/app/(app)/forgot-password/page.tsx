import Link from "next/link";
import { Suspense } from "react";
import { StatusMessages } from "@/components/auth/AuthForms";
import { requestPasswordReset } from "./actions";

const input =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-sm focus:border-zinc-900 focus:outline-none";

export default function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  return (
    <div className="mx-auto max-w-sm space-y-6 py-6">
      <div className="space-y-2 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight">Forgot your password?</h1>
        <p className="text-sm text-zinc-600">Enter your email. We&apos;ll send a link to set a new one.</p>
      </div>
      <Suspense>
        <StatusMessages searchParams={searchParams} />
      </Suspense>
      <form action={requestPasswordReset} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <input name="email" type="email" placeholder="Email" aria-label="Email" autoComplete="email" required className={input} />
        <button className="btn-press w-full rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700">
          Send reset link
        </button>
        <p className="text-center text-sm text-zinc-600">
          <Link href="/login" className="font-medium text-zinc-900 underline">
            Back to sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
