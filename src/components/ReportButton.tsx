"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { submitReport, type ReportTarget } from "@/lib/report";

// "Report a problem": asks for a reason and sends it to the admin queue.
export function ReportButton({ target, id, label = "Report a problem" }: { target: ReportTarget; id: string; label?: string }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "sent" | string>("idle");
  if (state === "sent") return <span className="text-xs text-zinc-500">{t("Reported. An admin will review it.")}</span>;
  return (
    <span className="text-xs">
      <button
        type="button"
        className="text-zinc-500 underline hover:text-red-700"
        onClick={async () => {
          const reason = prompt(t("What is the problem? An admin reviews every report."));
          if (!reason?.trim()) return;
          const { error } = await submitReport(target, id, reason);
          setState(error ?? "sent");
        }}
      >
        {t(label)}
      </button>
      {state !== "idle" && state !== "sent" && <span className="ml-2 text-red-700">{t(state)}</span>}
    </span>
  );
}
