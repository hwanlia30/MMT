"use client";

import { useT } from "@/lib/i18n/client";
import { useRef, useState, type RefObject } from "react";
import type { VideoPlayerHandle } from "@/components/VideoPlayer";
import { FOCUS_TAGS, VIDEO_TYPES } from "@/lib/critiques";
import {
  MAX_COMMENT_CHARS,
  MAX_DEMO_BYTES,
  MAX_DEMO_SECONDS,
  TAG_COLORS,
  formatMs,
  isPoint,
  type Segment,
} from "@/lib/segments";
import { readVideoDuration, resumableUpload } from "@/lib/upload";

// The note editor for the selected segment (PRD v2 US-1.5): focus tag,
// comment, optional demo clip, and a side-by-side preview.
export function SegmentEditor({
  segment,
  readOnly,
  userId,
  demoUrl,
  player,
  onChange,
  onDemoUploaded,
  onDelete,
}: {
  segment: Segment;
  readOnly: boolean;
  userId: string;
  demoUrl: string | null;
  player: RefObject<VideoPlayerHandle | null>;
  onChange: (patch: Partial<Segment>) => void;
  onDemoUploaded: (path: string, localUrl: string) => void;
  onDelete: () => void;
}) {
  const t = useT();
  const demo = useRef<HTMLVideoElement>(null);
  const [upload, setUpload] = useState<{ progress: number } | null>(null);
  const [error, setError] = useState("");
  const point = isPoint(segment);

  function nudge(edge: "inMs" | "outMs", deltaMs: number) {
    onChange({ [edge]: segment[edge] + deltaMs });
  }

  function setToPlayhead(edge: "inMs" | "outMs") {
    onChange({ [edge]: Math.round(player.current?.nowMs() ?? 0) });
  }

  async function pickDemo(file: File | undefined) {
    setError("");
    if (!file) return;
    if (!VIDEO_TYPES.includes(file.type)) return setError(t("The demo must be an MP4 or MOV file."));
    if (file.size > MAX_DEMO_BYTES) return setError(t("The demo must be 500 MB or smaller."));
    try {
      const seconds = await readVideoDuration(file);
      if (seconds > MAX_DEMO_SECONDS) return setError(t("The demo can be at most 2 minutes long."));
    } catch (e) {
      return setError(t((e as Error).message));
    }
    const ext = file.type === "video/quicktime" ? "mov" : "mp4";
    setUpload({ progress: 0 });
    try {
      const path = await resumableUpload("demos", `${userId}/${crypto.randomUUID()}.${ext}`, file, (p) =>
        setUpload({ progress: p }),
      ).done;
      onDemoUploaded(path, URL.createObjectURL(file));
    } catch (e) {
      setError(t("Upload stopped: {error}. Choose the file again to continue.", { error: (e as Error).message }));
    }
    setUpload(null);
  }

  // Student passage and demo at the same time.
  function playBoth() {
    player.current?.seek(segment.inMs);
    player.current?.play();
    if (demo.current) {
      demo.current.currentTime = 0;
      void demo.current.play();
    }
  }

  // Student passage first, then the demo.
  function playInTurn() {
    if (point) return playBoth();
    demo.current?.pause();
    player.current?.seek(segment.inMs);
    player.current?.play();
    const timer = setInterval(() => {
      if ((player.current?.nowMs() ?? 0) >= segment.outMs - 50) {
        clearInterval(timer);
        player.current?.pause();
        if (demo.current) {
          demo.current.currentTime = 0;
          void demo.current.play();
        }
      }
    }, 50);
  }

  const small = "rounded border border-zinc-300 bg-white px-1.5 py-0.5 text-xs hover:bg-zinc-100 disabled:opacity-40";

  return (
    <div className="space-y-4">
      <div className="space-y-1.5 text-sm">
        <div className="flex items-center justify-between">
          <span className="font-medium">{point ? t("Point marker") : t("Segment")}</span>
          {!readOnly && (
            <button type="button" onClick={onDelete} className="text-xs text-red-700 hover:underline">
              {t("Delete segment")}
            </button>
          )}
        </div>
        {(["inMs", "outMs"] as const).map((edge) =>
          point && edge === "outMs" ? null : (
            <div key={edge} className="flex items-center gap-1.5">
              <span className="w-10 text-xs text-zinc-500">{point ? t("At") : edge === "inMs" ? t("Start") : t("End")}</span>
              <span className="w-16 font-mono text-sm tabular-nums">{formatMs(segment[edge])}</span>
              {!readOnly && (
                <>
                  <button type="button" className={small} onClick={() => nudge(edge, -100)}>
                    −0.1s
                  </button>
                  <button type="button" className={small} onClick={() => nudge(edge, 100)}>
                    +0.1s
                  </button>
                  <button type="button" className={small} onClick={() => setToPlayhead(edge)}>
                    {t("Set to playhead")}
                  </button>
                </>
              )}
            </div>
          ),
        )}
      </div>

      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">
          {t("Focus tag")} <span className="text-red-700">*</span>
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {FOCUS_TAGS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              disabled={readOnly}
              onClick={() => onChange({ tag: value })}
              className={`rounded-full border px-2.5 py-1 text-xs ${
                segment.tag === value ? "border-transparent text-white" : "border-zinc-300 bg-white text-zinc-700"
              }`}
              style={segment.tag === value ? { background: TAG_COLORS[value] } : undefined}
            >
              {t(label)}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block space-y-1 text-sm">
        <span className="font-medium">
          {t("Comment")} <span className="text-red-700">*</span>
        </span>
        <textarea
          rows={5}
          maxLength={MAX_COMMENT_CHARS}
          value={segment.comment}
          readOnly={readOnly}
          onChange={(e) => onChange({ comment: e.target.value })}
          placeholder={t("What to fix and how, e.g. m. 24–28: the shift to 5th position lands flat; slide on the 2nd finger and listen for the open A.")}
          className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-2 text-sm"
        />
        <span className="block text-right text-xs text-zinc-500">
          {segment.comment.length}/{MAX_COMMENT_CHARS}
        </span>
      </label>

      <div className="space-y-2 text-sm">
        <span className="font-medium">{t("Demo clip (optional)")}</span>
        {demoUrl ? (
          <>
            <video ref={demo} src={demoUrl} controls playsInline className="aspect-video w-full rounded-md bg-black" />
            <div className="flex flex-wrap gap-2">
              <button type="button" className={small} onClick={playBoth}>
                ▶ {t("Play both")}
              </button>
              <button type="button" className={small} onClick={playInTurn}>
                ▶ {t("Student, then demo")}
              </button>
              {!readOnly && (
                <button type="button" className={`${small} text-red-700`} onClick={() => onChange({ demoPath: null })}>
                  {t("Remove demo")}
                </button>
              )}
            </div>
          </>
        ) : readOnly ? (
          <p className="text-xs text-zinc-500">{t("No demo for this segment.")}</p>
        ) : upload ? (
          <div>
            <div className="flex justify-between text-xs">
              <span>{t("Uploading demo…")}</span>
              <span>{Math.round(upload.progress * 100)}%</span>
            </div>
            <div className="mt-1 h-2 rounded bg-zinc-100">
              <div className="h-2 rounded bg-zinc-900" style={{ width: `${upload.progress * 100}%` }} />
            </div>
          </div>
        ) : (
          <>
            <input
              type="file"
              accept="video/mp4,video/quicktime"
              aria-label={t("Demo clip")}
              onChange={(e) => pickDemo(e.target.files?.[0])}
              className="block text-xs"
            />
            <p className="text-xs text-zinc-500">
              Record yourself playing this passage on your phone (up to 2 minutes), then upload it here.
            </p>
          </>
        )}
        {error && <p className="text-xs text-red-700">{error}</p>}
      </div>
    </div>
  );
}
