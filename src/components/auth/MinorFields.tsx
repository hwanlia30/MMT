"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

// Students under 18 give a parent or guardian's email; we invite them to
// create a linked parent account.
export function MinorFields({ inputClass }: { inputClass: string }) {
  const t = useT();
  const [minor, setMinor] = useState(false);
  return (
    <fieldset className="space-y-2 rounded-md border border-zinc-200 p-3 text-sm">
      <legend className="px-1 font-medium">{t("Are you under 18?")}</legend>
      <div className="flex gap-4">
        <label className="flex items-center gap-1.5">
          <input type="radio" name="is_minor" value="no" defaultChecked onChange={() => setMinor(false)} /> {t("No, I'm 18 or older")}
        </label>
        <label className="flex items-center gap-1.5">
          <input type="radio" name="is_minor" value="yes" onChange={() => setMinor(true)} /> {t("Yes, I'm under 18")}
        </label>
      </div>
      {minor && (
        <div className="space-y-1">
          <input
            name="guardian_email"
            type="email"
            required
            placeholder={t("Parent or guardian's email")}
            aria-label={t("Parent or guardian's email")}
            className={inputClass}
          />
          <p className="text-xs text-zinc-500">
            {t("We'll ask them to create a parent account. They can read your chats, and they approve before you contact a teacher outside the app.")}
          </p>
        </div>
      )}
    </fieldset>
  );
}
