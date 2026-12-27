"use client";

import { useT } from "@/lib/i18n/client";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { formatMs } from "@/lib/segments";

// Shared by the instructor Studio and the student viewer.
//
//   <VideoPlayer ref={player} src={url} loop={{ inMs, outMs }} onTime={setNowMs} />
//
// While `loop` is set, playback repeats that range. The parent controls the
// player through the ref (seek, play, pause, ...).

export type VideoPlayerHandle = {
  seek: (ms: number) => void;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  step: (frames: number) => void; // ±1 frame, assuming 30 fps
  nowMs: () => number;
  isPlaying: () => boolean;
};

export const SPEEDS = [0.5, 0.75, 1, 1.25];
const FRAME_MS = 1000 / 30;

export function VideoPlayer({
  ref,
  src,
  loop,
  onTime,
  onDuration,
  onPlayingChange,
  onError,
  className = "",
}: {
  ref?: Ref<VideoPlayerHandle>;
  src: string;
  loop?: { inMs: number; outMs: number } | null;
  onTime?: (ms: number) => void;
  onDuration?: (ms: number) => void;
  onPlayingChange?: (playing: boolean) => void;
  onError?: () => void;
  className?: string;
}) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [speed, setSpeed] = useState(1);

  const seek = useCallback((ms: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(ms, (v.duration || Infinity) * 1000)) / 1000;
    setNowMs(v.currentTime * 1000);
    onTime?.(v.currentTime * 1000);
  }, [onTime]);

  const play = useCallback(() => void video.current?.play().catch(() => {}), []);
  const pause = useCallback(() => video.current?.pause(), []);
  const toggle = useCallback(() => (video.current?.paused ? play() : pause()), [play, pause]);
  const step = useCallback(
    (frames: number) => {
      pause();
      seek((video.current?.currentTime ?? 0) * 1000 + frames * FRAME_MS);
    },
    [pause, seek],
  );

  useImperativeHandle(
    ref,
    () => ({
      seek,
      play,
      pause,
      toggle,
      step,
      nowMs: () => (video.current?.currentTime ?? 0) * 1000,
      isPlaying: () => Boolean(video.current && !video.current.paused),
    }),
    [seek, play, pause, toggle, step],
  );

  // Report the time ~60×/s while playing (timeupdate alone is only ~4×/s),
  // and wrap around when looping a range.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const v = video.current;
      if (v) {
        let ms = v.currentTime * 1000;
        if (loop && loop.outMs > loop.inMs && ms >= loop.outMs) {
          v.currentTime = loop.inMs / 1000;
          ms = loop.inMs;
        }
        setNowMs(ms);
        onTime?.(ms);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, loop, onTime]);

  useEffect(() => {
    if (video.current) video.current.playbackRate = speed;
  }, [speed]);

  // The browser may read the video's length before this component is ready to
  // listen (the page is rendered on the server), so check once on mount.
  useEffect(() => {
    const v = video.current;
    if (v && v.readyState >= 1 && v.duration) {
      setDurationMs(v.duration * 1000);
      onDuration?.(v.duration * 1000);
    }
    // Only on mount; later changes arrive through onLoadedMetadata.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const button = "rounded px-2 py-1 text-sm hover:bg-zinc-200 disabled:opacity-40";

  return (
    <div className={`overflow-hidden rounded-lg bg-black ${className}`}>
      <video
        ref={video}
        src={src}
        playsInline
        preload="auto"
        className="aspect-video w-full bg-black"
        onClick={toggle}
        onPlay={() => {
          setPlaying(true);
          onPlayingChange?.(true);
        }}
        onPause={() => {
          setPlaying(false);
          onPlayingChange?.(false);
        }}
        onLoadedMetadata={(e) => {
          const ms = e.currentTarget.duration * 1000;
          setDurationMs(ms);
          onDuration?.(ms);
          e.currentTarget.playbackRate = speed;
        }}
        onSeeked={(e) => {
          setNowMs(e.currentTarget.currentTime * 1000);
          onTime?.(e.currentTarget.currentTime * 1000);
        }}
        onError={onError}
      />
      <div className="flex flex-wrap items-center gap-1 bg-zinc-100 px-2 py-1.5 text-zinc-800">
        <button type="button" className={`${button} w-16 font-medium`} onClick={toggle}>
          {playing ? t("Pause") : t("Play")}
        </button>
        <button type="button" className={button} onClick={() => seek(nowMs - 5000)} title={t("Back 5 s")}>
          −5s
        </button>
        <button type="button" className={button} onClick={() => seek(nowMs + 5000)} title={t("Forward 5 s")}>
          +5s
        </button>
        <button type="button" className={button} onClick={() => step(-1)} title={t("Previous frame")}>
          ◂ {t("frame")}
        </button>
        <button type="button" className={button} onClick={() => step(1)} title={t("Next frame")}>
          {t("frame")} ▸
        </button>
        <label className="ml-1 flex items-center gap-1 text-sm">
          {t("Speed")}
          <select
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            className="rounded border border-zinc-300 bg-white px-1 py-0.5 text-sm"
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </label>
        {loop && loop.outMs > loop.inMs && (
          <span className="rounded bg-amber-200 px-2 py-0.5 text-xs text-amber-900">
            Looping {formatMs(loop.inMs)}–{formatMs(loop.outMs)}
          </span>
        )}
        <span className="ml-auto font-mono text-sm tabular-nums">
          {formatMs(nowMs)} / {formatMs(durationMs)}
        </span>
      </div>
    </div>
  );
}
