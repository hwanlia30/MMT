"use client";

import { useT } from "@/lib/i18n/client";
import Image from "next/image";
import Link from "next/link";
import { useMotionValueEvent, useScroll } from "motion/react";
import { useState } from "react";
import { LanguageSwitch } from "@/components/LanguageSwitch";

// Sticky header: clear over the hero, then slightly see-through with a blur
// once the page scrolls. Just the name and one Sign in button (it fits on
// phones too, so there is no menu). Sign-up buttons are lower on the page.
export function Header({ signInHref }: { signInHref: string }) {
  const t = useT();
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 24));

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-500 ${
        scrolled ? "border-b border-ink/10 bg-paper/75 text-ink backdrop-blur-md" : "border-b border-transparent text-paper"
      }`}
    >
      <nav className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 text-[15px] font-bold tracking-tight">
          <Image src="/logo.svg" alt="" width={28} height={28} unoptimized />
          Virtuoso Connect
        </Link>
        <LanguageSwitch className="ml-auto bg-white/90" />
        <Link
          href={signInHref}
          className={`btn-press rounded-full px-5 py-2 text-sm font-medium transition-colors ${
            scrolled ? "bg-ink text-paper hover:bg-wine" : "bg-paper text-ink hover:bg-cream"
          }`}
        >
          {t("Sign in")}
        </Link>
      </nav>
    </header>
  );
}
