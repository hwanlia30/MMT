import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/(app)/login/actions";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { getT } from "@/lib/i18n/server";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { LanguageSwitch } from "./LanguageSwitch";
import { NavLink } from "./NavLink";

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
        <Suspense fallback={<LanguageSwitch className="ml-auto" />}>
          <UserMenu />
        </Suspense>
      </nav>
    </header>
  );
}

// Tabs depend on the role saved at sign-up. Teachers get their own area;
// students and admins keep the library and musicians.
const TABS = {
  instructor: [
    { href: "/", label: "Dashboard", exact: true },
    { href: "/critiques", label: "Requests" },
    { href: "/messages", label: "Messages" },
    { href: "/teach/availability", label: "Busy dates" },
    { href: "/library/mine", label: "My videos" },
    { href: "/account", label: "Profile" },
  ],
  student: [
    { href: "/library", label: "Library" },
    { href: "/teachers", label: "Musicians" },
    { href: "/critiques", label: "My critiques" },
    { href: "/messages", label: "Messages" },
  ],
  parent: [
    { href: "/", label: "Home", exact: true },
    { href: "/messages", label: "Children's chats" },
    { href: "/account", label: "Profile" },
  ],
  admin: [
    { href: "/library", label: "Library" },
    { href: "/teachers", label: "Musicians" },
    { href: "/admin", label: "Admin" },
  ],
};

async function UserMenu() {
  const { email, profile } = hasSupabaseEnv ? await getCurrentUser() : { email: null, profile: null };
  const t = await getT();
  if (!profile) return <LanguageSwitch className="ml-auto" />;
  const unread = profile.role === "admin" ? 0 : await unreadCount();

  return (
    <>
      {TABS[profile.role].map((tab) => (
        <NavLink key={tab.href} href={tab.href} exact={"exact" in tab && tab.exact}>
          {t(tab.label)}
          {tab.href === "/messages" && unread > 0 && (
            <span className="ml-1 rounded-full bg-wine px-1.5 py-px text-xs font-semibold text-white" aria-label={t("{n} unread", { n: unread })}>
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </NavLink>
      ))}
      <div className="ml-auto flex items-center gap-3">
        <LanguageSwitch />
        <Link href="/account" className={link}>
          {profile.display_name || email}
          <span className="ml-2 rounded bg-zinc-100 px-2 py-0.5 text-xs">
            {t(profile.role === "instructor" ? "teacher" : profile.role === "parent" ? "parent or guardian" : profile.role)}
          </span>
        </Link>
        <form action={signOut}>
          <button className={link}>{t("Sign out")}</button>
        </form>
      </div>
    </>
  );
}

async function unreadCount() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("unread_message_count");
  return typeof data === "number" ? data : 0;
}
