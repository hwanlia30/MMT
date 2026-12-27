"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

// Text someone wrote, shown in the reader's language when a machine
// translation exists, with a button to see the original.
export function MachineText({
  text,
  translated,
  className = "",
  as: Tag = "p",
}: {
  text: string;
  translated?: string;
  className?: string;
  as?: "p" | "span" | "div";
}) {
  const t = useT();
  const [original, setOriginal] = useState(false);
  if (!translated || translated === text) return <Tag className={className}>{text}</Tag>;
  return (
    <Tag className={className}>
      {original ? text : translated}
      <span className="mt-1 block whitespace-normal text-xs font-normal text-zinc-500">
        {original ? null : <>{t("Translated by DeepL")} · </>}
        <button type="button" onClick={() => setOriginal((o) => !o)} className="underline hover:text-zinc-800">
          {original ? t("Show translation") : t("Show original")}
        </button>
      </span>
    </Tag>
  );
}
