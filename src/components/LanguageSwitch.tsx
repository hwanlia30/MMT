"use client";

import { useTransition } from "react";
import { setLanguage } from "@/lib/i18n/actions";
import { useT } from "@/lib/i18n/client";

const LABELS = { ko: "한국어", en: "English" } as const;

// Header switch between Korean and English, remembered in a cookie.
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label={t("Language")} className={`flex overflow-hidden rounded-full border border-zinc-300 text-xs ${className}`}>
      {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={t.locale === l}
          disabled={pending}
          onClick={() => start(() => setLanguage(l))}
          className={`px-2.5 py-1 ${t.locale === l ? "bg-zinc-900 text-white" : "bg-white text-zinc-700 hover:bg-zinc-100"}`}
        >
          {LABELS[l]}
        </button>
      ))}
    </div>
  );
}
