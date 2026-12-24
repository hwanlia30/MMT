"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import { useState } from "react";
import { EASE } from "./motion";

// Sticky header: clear over the hero, then slightly see-through with a blur
// once the page scrolls. On phones the links move into a menu.
export function Header({ signInHref }: { signInHref: string }) {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 24));
  const solid = scrolled || open;

  const links = [
    { href: "/login?next=/teachers", label: "Musicians" },
    { href: signInHref, label: "Sign in" },
  ];

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-500 ${
        solid ? "border-b border-ink/10 bg-paper/75 text-ink backdrop-blur-md" : "border-b border-transparent text-paper"
      }`}
    >
      <nav className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 text-[15px] font-bold tracking-tight">
          <Image src="/logo.svg" alt="" width={28} height={28} unoptimized />
          Virtuoso Connect
        </Link>
        <div className="ml-auto hidden items-center gap-7 text-sm md:flex">
          {links.map((l) => (
            <Link key={l.label} href={l.href} className="opacity-80 transition-opacity hover:opacity-100">
              {l.label}
            </Link>
          ))}
          <Link
            href="/signup"
            className={`rounded-full px-5 py-2 font-medium transition-colors ${
              solid ? "bg-ink text-paper hover:bg-ink/85" : "bg-paper text-ink hover:bg-paper/85"
            }`}
          >
            Sign up
          </Link>
        </div>
        <button
          type="button"
          className="ml-auto flex h-10 w-10 items-center justify-center md:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="relative block h-3 w-5">
            <span
              className={`absolute left-0 h-px w-5 bg-current transition-transform duration-300 ${open ? "top-1.5 rotate-45" : "top-0"}`}
            />
            <span
              className={`absolute left-0 h-px w-5 bg-current transition-transform duration-300 ${open ? "top-1.5 -rotate-45" : "top-3"}`}
            />
          </span>
        </button>
      </nav>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.5, ease: EASE }}
            className="overflow-hidden md:hidden"
          >
            <div className="flex flex-col gap-1 px-5 pb-6 pt-2 text-base">
              {links.map((l) => (
                <Link key={l.label} href={l.href} className="py-2" onClick={() => setOpen(false)}>
                  {l.label}
                </Link>
              ))}
              <Link href="/signup" className="mt-2 rounded-full bg-ink px-5 py-3 text-center font-medium text-paper">
                Sign up
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
