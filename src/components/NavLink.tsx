"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// A header tab, underlined when it is the page you're on.
export function NavLink({ href, children, exact = false }: { href: string; children: React.ReactNode; exact?: boolean }) {
  const path = usePathname();
  const active = exact ? path === href : path === href || path.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`border-b-2 py-1 transition-colors duration-300 ${
        active ? "border-wine font-medium text-zinc-900" : "border-transparent text-zinc-600 hover:text-zinc-900"
      }`}
    >
      {children}
    </Link>
  );
}
