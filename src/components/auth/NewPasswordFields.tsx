"use client";

import { useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { MIN_PASSWORD } from "@/lib/passwords";

const input =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-sm focus:border-zinc-900 focus:outline-none";


// Stops paste, copy, cut and drag-drop, so the password is typed both times.
const block = (e: React.SyntheticEvent) => e.preventDefault();
const noPaste = { onPaste: block, onCopy: block, onCut: block, onDrop: block, onDragStart: block };

// "Password" and t("Type the password again"). The form can't be sent until
// they match (the browser shows the message). The server checks again.
export function NewPasswordFields({ label = "Password" }: { label?: string }) {
  const t = useT();
  const MISMATCH = t("The passwords don't match");
  const confirmRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const mismatch = confirm.length > 0 && password !== confirm;

  function check(next: { password?: string; confirm?: string }) {
    const p = next.password ?? password;
    const c = next.confirm ?? confirm;
    confirmRef.current?.setCustomValidity(c && p !== c ? MISMATCH : "");
  }

  return (
    <>
      <input
        name="password"
        type="password"
        placeholder={t("{label} (min. {n} characters)", { label: t(label), n: MIN_PASSWORD })}
        aria-label={t(label)}
        autoComplete="new-password"
        minLength={MIN_PASSWORD}
        required
        className={input}
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          check({ password: e.target.value });
        }}
        {...noPaste}
      />
      <input
        ref={confirmRef}
        name="password_confirm"
        type="password"
        placeholder={t("Type the password again")}
        aria-label={t("Type the password again")}
        aria-invalid={mismatch}
        aria-describedby="password-mismatch"
        autoComplete="new-password"
        required
        className={`${input} ${mismatch ? "border-red-500 focus:border-red-600" : ""}`}
        value={confirm}
        onChange={(e) => {
          setConfirm(e.target.value);
          check({ confirm: e.target.value });
        }}
        {...noPaste}
      />
      <p id="password-mismatch" aria-live="polite" className="min-h-5 text-sm text-red-700">
        {mismatch ? MISMATCH : ""}
      </p>
    </>
  );
}
