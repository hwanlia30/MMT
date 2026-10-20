import Link from "next/link";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";

export default function Home() {
  return (
    <div className="space-y-6">
      {!hasSupabaseEnv && <SetupNotice />}
      <h1 className="text-3xl font-semibold tracking-tight">VirtuosoConnect</h1>
      <p className="max-w-2xl text-zinc-600">
        Expert feedback on your audition pieces, from verified instructors, at a fraction of the
        cost of a private lesson.
      </p>
      <div className="flex gap-3">
        <Link
          href="/repertoire"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Browse repertoire
        </Link>
        <Link
          href="/login"
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-white"
        >
          Sign in or sign up
        </Link>
      </div>
    </div>
  );
}
