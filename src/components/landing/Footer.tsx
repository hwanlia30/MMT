import Link from "next/link";
import { getT } from "@/lib/i18n/server";

const links = [
  { href: "/login?next=/teachers", label: "Musicians" },
  { href: "/signup", label: "Sign up" },
  { href: "/login", label: "Sign in" },
  { href: "/privacy", label: "Privacy" },
];

export async function Footer() {
  const t = await getT();
  return (
    <footer className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-12 text-sm text-ink/55 sm:flex-row sm:items-center sm:justify-between sm:px-8">
      <p>© 2026 VirtuosoConnect</p>
      <nav className="flex flex-wrap gap-6">
        {links.map((l) => (
          <Link key={l.label} href={l.href} className="hover:text-ink">
            {t(l.label)}
          </Link>
        ))}
      </nav>
    </footer>
  );
}
