import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/login/actions";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";

export function SiteHeader() {
  return (
    <header className="border-b border-zinc-200 bg-white">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm">
        <Link href="/" className="font-semibold">
          VirtuosoConnect
        </Link>
        <Link href="/library" className="text-zinc-600 hover:text-zinc-900">
          Library
        </Link>
        <Link href="/teachers" className="text-zinc-600 hover:text-zinc-900">
          Teachers
        </Link>
        <Link href="/critiques" className="text-zinc-600 hover:text-zinc-900">
          Critiques
        </Link>
        <div className="ml-auto flex items-center gap-3">
          {/* Reads the login cookie, so it streams in after the static header. */}
          <Suspense>
            <UserMenu />
          </Suspense>
        </div>
      </nav>
    </header>
  );
}

async function UserMenu() {
  const { email, profile } = hasSupabaseEnv
    ? await getCurrentUser()
    : { email: null, profile: null };

  return profile ? (
    <>
      {profile.role === "admin" && (
        <Link href="/admin" className="text-zinc-600 hover:text-zinc-900">
          Admin
        </Link>
      )}
      <Link href="/account" className="text-zinc-600 hover:text-zinc-900">
        {profile.display_name || email}
        <span className="ml-2 rounded bg-zinc-100 px-2 py-0.5 text-xs">
          {profile.role === "instructor" ? "teacher" : profile.role}
        </span>
      </Link>
      <form action={signOut}>
        <button className="text-zinc-600 hover:text-zinc-900">Sign out</button>
      </form>
    </>
  ) : (
    <Link href="/login" className="text-zinc-600 hover:text-zinc-900">
      Sign in
    </Link>
  );
}
