import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/(app)/login/actions";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";

const link = "text-zinc-600 hover:text-zinc-900";

export function SiteHeader() {
  return (
    <header className="border-b border-zinc-200 bg-paper">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm">
        <Link href="/" className="flex items-center gap-2 font-extrabold tracking-tight">
          <Image src="/logo.svg" alt="" width={28} height={28} unoptimized />
          Virtuoso Connect
        </Link>
        {/* Reads the login cookie, so it streams in after the static header. */}
        <Suspense>
          <UserMenu />
        </Suspense>
      </nav>
    </header>
  );
}

// Tabs and account links appear once signed in; signed out, the front page
// is the sign-in page.
async function UserMenu() {
  const { email, profile } = hasSupabaseEnv ? await getCurrentUser() : { email: null, profile: null };
  if (!profile) return null;

  return (
    <>
      <Link href="/library" className={link}>
        Library
      </Link>
      <Link href="/teachers" className={link}>
        Musicians
      </Link>
      <div className="ml-auto flex items-center gap-3">
        {profile.role === "admin" ? (
          <Link href="/admin" className={link}>
            Admin
          </Link>
        ) : (
          <Link href="/critiques" className={link}>
            {profile.role === "instructor" ? "Critique queue" : "My critiques"}
          </Link>
        )}
        <Link href="/account" className={link}>
          {profile.display_name || email}
          <span className="ml-2 rounded bg-zinc-100 px-2 py-0.5 text-xs">
            {profile.role === "instructor" ? "teacher" : profile.role}
          </span>
        </Link>
        <form action={signOut}>
          <button className={link}>Sign out</button>
        </form>
      </div>
    </>
  );
}
