import Link from "next/link";

// Signed-out landing page (replaced by the full design in the next step).
export function LandingPage() {
  return (
    <main className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center gap-6 px-4 py-24 text-center">
      <h1 className="text-4xl font-extrabold tracking-tight">Virtuoso Connect</h1>
      <div className="flex gap-3">
        <Link href="/signup" className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white">
          Sign up
        </Link>
        <Link href="/login" className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-semibold">
          Sign in
        </Link>
      </div>
    </main>
  );
}
