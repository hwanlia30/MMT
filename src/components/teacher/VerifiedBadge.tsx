"use client";

import { useT } from "@/lib/i18n/client";
import { badgeText, badgeTooltip, type Badge } from "@/lib/verification";

// "Verified 2027", with what it means on hover, focus and for screen readers.
export function VerifiedBadge({ badge, size = "sm" }: { badge: Pick<Badge, "verified_year"> | null | undefined; size?: "sm" | "md" }) {
  const t = useT();
  if (!badge) return null;
  const tip = badgeTooltip(t);
  return (
    <span
      tabIndex={0}
      className={`group relative inline-flex items-center gap-1 rounded-full bg-sky-100 font-semibold text-sky-900 ring-1 ring-sky-300 outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${size === "md" ? "px-2.5 py-1 text-sm" : "px-2 py-0.5 text-xs"}`}
    >
      <svg aria-hidden viewBox="0 0 20 20" className={size === "md" ? "h-4 w-4" : "h-3.5 w-3.5"} fill="currentColor">
        <path d="M10 1.5l2.1 1.6 2.6-.2.9 2.5 2.2 1.4-.8 2.5.8 2.5-2.2 1.4-.9 2.5-2.6-.2L10 18.5l-2.1-1.6-2.6.2-.9-2.5-2.2-1.4.8-2.5-.8-2.5 2.2-1.4.9-2.5 2.6.2z" />
        <path d="M8.6 12.6L6.3 10.3l1-1 1.3 1.3 4-4 1 1z" fill="white" />
      </svg>
      {badgeText(badge, t)}
      <span className="sr-only">: {tip}</span>
      <span
        aria-hidden
        className="pointer-events-none absolute top-full left-0 z-20 mt-1.5 hidden w-64 rounded-md bg-zinc-900 px-3 py-2 text-xs leading-snug font-normal text-white shadow-lg group-hover:block group-focus:block"
      >
        {tip}
      </span>
    </span>
  );
}
