"use client";

import { useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { VideoPlayer, type VideoPlayerHandle } from "@/components/VideoPlayer";
import { formatRange } from "@/lib/segments";

type Chapter = { id: number; in_ms: number; out_ms: number; title: string; note: string };

// A library video with its chapters: pick one to jump there and loop it.
export function LibraryPlayer({ src, chapters }: { src: string; chapters: Chapter[] }) {
  const t = useT();
  const player = useRef<VideoPlayerHandle>(null);
  const [selected, setSelected] = useState<Chapter | null>(null);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <VideoPlayer
        ref={player}
        src={src}
        loop={selected && selected.out_ms > selected.in_ms ? { inMs: selected.in_ms, outMs: selected.out_ms } : null}
      />
      <div className="space-y-2">
        <h2 className="text-sm font-semibold">{t("Chapters")}</h2>
        {chapters.length === 0 && <p className="text-sm text-zinc-600">{t("No chapters.")}</p>}
        <ul className="space-y-2">
          {chapters.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  setSelected(selected?.id === c.id ? null : c);
                  player.current?.seek(c.in_ms);
                  player.current?.play();
                }}
                className={`w-full rounded-md border p-2 text-left text-sm ${selected?.id === c.id ? "border-zinc-900 bg-white" : "border-zinc-200 bg-white hover:bg-zinc-50"}`}
              >
                <span className="font-mono text-xs text-zinc-500">{formatRange({ inMs: c.in_ms, outMs: c.out_ms })}</span>{" "}
                <span className="font-medium">{c.title}</span>
                {c.note && <span className="mt-1 block whitespace-pre-wrap text-zinc-700">{c.note}</span>}
              </button>
            </li>
          ))}
        </ul>
        {selected && <p className="text-xs text-zinc-500">{t("Looping this chapter. Click it again to stop.")}</p>}
      </div>
    </div>
  );
}
