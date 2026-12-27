"use client";

import { useT } from "@/lib/i18n/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { VideoPlayer, type VideoPlayerHandle } from "@/components/VideoPlayer";
import { focusLabel } from "@/lib/critiques";
import {
  MAX_SUMMARY_CHARS,
  MAX_TOP_PRIORITIES,
  MIN_SUMMARY_CHARS,
  TAG_COLORS,
  UNTAGGED_COLOR,
  byStart,
  clampRange,
  critiqueProblems,
  formatRange,
  isPoint,
  toRow,
  type Segment,
} from "@/lib/segments";
import { mediaUrl, openCritique, saveDraft, submitCritique } from "./actions";
import { SegmentEditor } from "./SegmentEditor";
import { Timeline } from "./Timeline";

type Draft = { segments: Segment[]; summary: string; topPriorityIds: string[] };
type SaveState = { status: "saved" | "unsaved" | "saving" | "error"; at?: string; message?: string };

const AUTOSAVE_DELAY_MS = 1500;
const STUDIO_TICK_SECONDS = 15;
const IDLE_AFTER_MS = 60_000;

// Without a start (I), pressing O marks the last few seconds.
const DEFAULT_SEGMENT_MS = 3000;

export function Studio({
  requestId,
  userId,
  readOnly,
  videoUrl: initialVideoUrl,
  videoPath,
  scoreUrl,
  initialDraft,
  serverSavedAt,
  demoUrls: initialDemoUrls,
}: {
  requestId: string;
  userId: string;
  readOnly: boolean;
  videoUrl: string;
  videoPath: string;
  scoreUrl: string | null;
  initialDraft: Draft;
  serverSavedAt: string | null;
  demoUrls: Record<string, string>;
}) {
  const t = useT();
  const player = useRef<VideoPlayerHandle>(null);
  const backupKey = `studio-draft:${requestId}`;

  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingInMs, setPendingInMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [videoUrl, setVideoUrl] = useState(initialVideoUrl);
  const [demoUrls, setDemoUrls] = useState(initialDemoUrls);
  const [save, setSave] = useState<SaveState>({ status: "saved", at: serverSavedAt ?? undefined });
  const [ready, setReady] = useState(readOnly);
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [showScore, setShowScore] = useState(Boolean(scoreUrl));

  const dirty = useRef(false);
  const lastActivity = useRef(0);
  const playing = useRef(false);

  const segments = [...draft.segments].sort(byStart);
  const selected = segments.find((s) => s.id === selectedId) ?? null;

  // --- Opening: create the draft on the server, and restore unsaved local work.
  useEffect(() => {
    if (readOnly) return;
    openCritique(requestId).then(({ error }) => {
      if (error) return setSave({ status: "error", message: error });
      let backup: { at: string; draft: Draft } | null = null;
      try {
        backup = JSON.parse(localStorage.getItem(backupKey) ?? "null");
      } catch {}
      if (backup && (!serverSavedAt || backup.at > serverSavedAt)) {
        setDraft(backup.draft);
        dirty.current = true;
        setSave({ status: "unsaved" });
        setNotice("Restored changes that hadn't been saved yet."); // translated when shown
      }
      setReady(true);
    });
  }, [readOnly, requestId, backupKey, serverSavedAt]);

  // --- Every edit goes through here: local backup now, server save shortly.
  const update = useCallback(
    (change: (d: Draft) => Draft) => {
      if (readOnly) return;
      setDraft((d) => {
        const next = change(d);
        try {
          localStorage.setItem(backupKey, JSON.stringify({ at: new Date().toISOString(), draft: next }));
        } catch {}
        return next;
      });
      dirty.current = true;
      setSave({ status: "unsaved" });
    },
    [readOnly, backupKey],
  );

  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  // Sends the draft to the server. Returns false if it could not be saved.
  const flush = useCallback(async () => {
    if (!dirty.current) return true;
    if (!ready || readOnly) return false;
    dirty.current = false;
    setSave({ status: "saving" });
    const current = draftRef.current;
    const result = await saveDraft(requestId, {
      summary: current.summary,
      topPriorityIds: current.topPriorityIds,
      segments: current.segments.map(toRow),
    });
    if (result.error) {
      dirty.current = true;
      setSave({ status: "error", message: result.error });
      return false;
    }
    if (!dirty.current) {
      setSave({ status: "saved", at: result.savedAt! });
      try {
        localStorage.removeItem(backupKey);
      } catch {}
    }
    return true;
  }, [ready, readOnly, requestId, backupKey]);

  // Save 1.5 s after the last change, and retry every 10 s if a save failed.
  useEffect(() => {
    if (save.status !== "unsaved") return;
    const timer = setTimeout(flush, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, save.status, flush]);
  useEffect(() => {
    const timer = setInterval(() => dirty.current && flush(), 10_000);
    return () => clearInterval(timer);
  }, [flush]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => dirty.current && e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // --- Studio time: count each second the tab is visible and the instructor
  // is active (typing, clicking, or the video is playing). Sent every 15 s,
  // when leaving the tab, and before submitting.
  const unsentSeconds = useRef(0);
  const sendStudioTime = useCallback(async () => {
    const seconds = unsentSeconds.current;
    if (readOnly || seconds <= 0) return;
    unsentSeconds.current = 0;
    // keepalive lets the request finish even if the tab is being closed.
    await fetch(`/critiques/${requestId}/studio/time`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ seconds }),
      keepalive: true,
    }).catch(() => {});
  }, [readOnly, requestId]);

  useEffect(() => {
    if (readOnly) return;
    const active = () => (lastActivity.current = Date.now());
    active();
    const events = ["keydown", "pointerdown", "pointermove", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, active, { passive: true }));
    let ticks = 0;
    const timer = setInterval(() => {
      const busy = playing.current || Date.now() - lastActivity.current < IDLE_AFTER_MS;
      if (document.visibilityState === "visible" && busy) unsentSeconds.current += 1;
      if (++ticks % STUDIO_TICK_SECONDS === 0) void sendStudioTime();
    }, 1000);
    // Leaving the tab, reloading or closing it.
    const hidden = () => document.visibilityState === "hidden" && void sendStudioTime();
    window.addEventListener("pagehide", hidden);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      events.forEach((e) => window.removeEventListener(e, active));
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", hidden);
      clearInterval(timer);
      void sendStudioTime();
    };
  }, [readOnly, sendStudioTime]);

  // --- Segment operations
  const addSegment = useCallback(
    (inMs: number, outMs: number) => {
      const range = inMs === outMs ? { inMs: Math.round(inMs), outMs: Math.round(inMs) } : clampRange(inMs, outMs, durationMs);
      const segment: Segment = { id: crypto.randomUUID(), ...range, tag: null, comment: "", demoPath: null };
      update((d) => ({ ...d, segments: [...d.segments, segment] }));
      setSelectedId(segment.id);
    },
    [durationMs, update],
  );

  const changeSegment = useCallback(
    (id: string, patch: Partial<Segment>) =>
      update((d) => ({
        ...d,
        segments: d.segments.map((s) => {
          if (s.id !== id) return s;
          const next = { ...s, ...patch };
          if (!("inMs" in patch) && !("outMs" in patch)) return next;
          // Point markers move as a whole; ranges stay valid.
          if (isPoint(s)) {
            const at = Math.max(0, Math.min(durationMs, patch.inMs ?? patch.outMs ?? s.inMs));
            return { ...next, inMs: at, outMs: at };
          }
          return { ...next, ...clampRange(next.inMs, next.outMs, durationMs) };
        }),
      })),
    [durationMs, update],
  );

  const deleteSegment = useCallback(
    (id: string) => {
      update((d) => ({
        ...d,
        segments: d.segments.filter((s) => s.id !== id),
        topPriorityIds: d.topPriorityIds.filter((x) => x !== id),
      }));
      setSelectedId(null);
    },
    [update],
  );

  function select(id: string | null) {
    setSelectedId(id);
    const s = segments.find((x) => x.id === id);
    if (s) player.current?.seek(s.inMs);
  }

  function togglePriority(id: string) {
    update((d) => ({
      ...d,
      topPriorityIds: d.topPriorityIds.includes(id)
        ? d.topPriorityIds.filter((x) => x !== id)
        : d.topPriorityIds.length < MAX_TOP_PRIORITIES
          ? [...d.topPriorityIds, id]
          : d.topPriorityIds,
    }));
  }

  // --- Keyboard (PRD v2 FR-1.4.2, 1.4.3, 1.4.5). Ignored while typing.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]") || e.metaKey || e.ctrlKey) return;
      // Don't let Space also "click" whichever button was clicked last.
      if (el.tagName === "BUTTON") el.blur();
      const p = player.current;
      if (!p) return;
      const now = Math.round(p.nowMs());
      const key = e.key.toLowerCase();
      const sel = segments.find((s) => s.id === selectedId);

      if (key === " ") p.toggle();
      else if (key === "escape") {
        setSelectedId(null);
        setPendingInMs(null);
      } else if (key === "," || key === ".") p.step(key === "," ? -1 : 1);
      else if ((key === "arrowleft" || key === "arrowright") && sel && (e.shiftKey || e.altKey) && !readOnly) {
        const delta = key === "arrowleft" ? -100 : 100;
        changeSegment(sel.id, e.altKey ? { inMs: sel.inMs + delta } : { outMs: sel.outMs + delta });
      } else if (key === "arrowleft" || key === "arrowright") p.seek(now + (key === "arrowleft" ? -5000 : 5000));
      else if (readOnly) return;
      else if (key === "i") setPendingInMs(now);
      else if (key === "o") {
        addSegment(pendingInMs ?? Math.max(0, now - DEFAULT_SEGMENT_MS), now);
        setPendingInMs(null);
      } else if (key === "m") addSegment(now, now);
      else if ((key === "delete" || key === "backspace") && sel) {
        if (confirm(t("Delete the segment at {time}?", { time: formatRange(sel) }))) deleteSegment(sel.id);
      } else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly, segments, selectedId, pendingInMs, addSegment, changeSegment, deleteSegment, t]);

  async function submit() {
    const found = critiqueProblems(segments, draft.summary, t);
    setProblems(found);
    if (found.length) return;
    if (!confirm(t("Deliver this critique to the student? You won't be able to edit it afterwards."))) return;
    setSubmitting(true);
    dirty.current = true;
    await sendStudioTime();
    if (!(await flush())) {
      setProblems([t("Couldn't save your latest changes. Check your connection and try again.")]);
      return setSubmitting(false);
    }
    const result = await submitCritique(requestId);
    // On success the action redirects, so we only get here on failure.
    setProblems([t(result.error)]);
    setSubmitting(false);
  }

  const loop = selected && !isPoint(selected) ? { inMs: selected.inMs, outMs: selected.outMs } : null;
  const incomplete = (s: Segment) => !s.tag || !s.comment.trim();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <SaveBadge save={save} readOnly={readOnly} />
        {notice && <span className="text-amber-800">{t(notice)}</span>}
        {scoreUrl && (
          <button type="button" onClick={() => setShowScore((v) => !v)} className="ml-auto underline">
            {showScore ? t("Hide score") : t("Show score")}
          </button>
        )}
      </div>

      <div className={`grid gap-4 ${showScore ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]" : ""}`}>
        <div className="space-y-3">
          <VideoPlayer
            ref={player}
            src={videoUrl}
            loop={loop}
            onTime={setNowMs}
            onDuration={setDurationMs}
            onPlayingChange={(p) => (playing.current = p)}
            onError={async () => {
              const fresh = await mediaUrl("performances", videoPath);
              if (fresh && fresh !== videoUrl) setVideoUrl(fresh);
            }}
          />
          <Timeline
            segments={segments}
            durationMs={durationMs}
            nowMs={nowMs}
            pendingInMs={pendingInMs}
            selectedId={selectedId}
            readOnly={readOnly}
            onSeek={(ms) => player.current?.seek(ms)}
            onSelect={select}
            onCreate={addSegment}
            onResize={(id, edge, ms) => changeSegment(id, edge === "in" ? { inMs: ms } : { outMs: ms })}
          />
          {!readOnly && (
            <p className="text-xs leading-relaxed text-zinc-600">
              <Key>I</Key> {t("mark start")} · <Key>O</Key> {t("mark end")} · <Key>M</Key> {t("point marker")} · <Key>Space</Key>{" "}
              {t("play/pause")} · <Key>←</Key>
              <Key>→</Key> ±5 s · <Key>,</Key>
              <Key>.</Key> {t("±1 frame")} · <Key>Alt</Key>/<Key>Shift</Key>+<Key>←</Key>
              <Key>→</Key> {t("nudge start/end of the selected segment")} · <Key>Esc</Key> {t("deselect")} ·{" "}
              {t("or drag across the timeline")}
              {pendingInMs !== null && <span className="ml-2 font-medium text-emerald-700">{t("Start marked, press O to end")}</span>}
            </p>
          )}
        </div>
        {showScore && scoreUrl && (
          <iframe src={scoreUrl} title={t("Score")} className="h-[70vh] w-full rounded-lg border border-zinc-300 bg-white" />
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4">
          <h2 className="font-semibold">{t("Segments ({n})", { n: segments.length })}</h2>
          {segments.length === 0 && (
            <p className="text-sm text-zinc-600">
              {t("Play the video and press I where a passage starts and O where it ends.")}
            </p>
          )}
          <ul className="divide-y divide-zinc-100">
            {segments.map((s) => (
              <li
                key={s.id}
                onClick={() => select(s.id)}
                className={`flex cursor-pointer items-start gap-2 px-2 py-2 text-sm ${s.id === selectedId ? "bg-zinc-100" : "hover:bg-zinc-50"}`}
              >
                <span
                  className="mt-1 h-3 w-3 shrink-0 rounded-sm"
                  style={{ background: s.tag ? TAG_COLORS[s.tag] : UNTAGGED_COLOR }}
                />
                <span className="w-28 shrink-0 font-mono text-xs tabular-nums">{formatRange(s)}</span>
                <span className="min-w-0 flex-1">
                  <span className="text-xs text-zinc-500">{s.tag ? focusLabel(s.tag, t) : t("No tag")}</span>
                  {s.demoPath && <span className="ml-1 text-xs text-zinc-500">· {t("demo")}</span>}
                  <span className="block truncate">{s.comment.split("\n")[0] || <em className="text-zinc-400">{t("No comment")}</em>}</span>
                </span>
                {incomplete(s) && <span className="text-xs text-amber-700">{t("incomplete")}</span>}
                <button
                  type="button"
                  disabled={readOnly}
                  title={t("Top priority")}
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePriority(s.id);
                  }}
                  className={draft.topPriorityIds.includes(s.id) ? "text-amber-500" : "text-zinc-300 hover:text-zinc-500"}
                >
                  ★
                </button>
              </li>
            ))}
          </ul>
          {segments.length > 0 && (
            <p className="text-xs text-zinc-500">
              {t("★ marks up to {max} top priorities for the student ({n} chosen).", { max: MAX_TOP_PRIORITIES, n: draft.topPriorityIds.length })}
            </p>
          )}
        </section>

        <section className="rounded-lg border border-zinc-200 bg-white p-4">
          {selected ? (
            <SegmentEditor
              key={selected.id}
              segment={selected}
              readOnly={readOnly}
              userId={userId}
              demoUrl={selected.demoPath ? (demoUrls[selected.demoPath] ?? null) : null}
              player={player}
              onChange={(patch) => changeSegment(selected.id, patch)}
              onDemoUploaded={(path, url) => {
                setDemoUrls((m) => ({ ...m, [path]: url }));
                changeSegment(selected.id, { demoPath: path });
              }}
              onDelete={() => deleteSegment(selected.id)}
            />
          ) : (
            <p className="text-sm text-zinc-600">{t("Select a segment to write its comment and add a demo clip.")}</p>
          )}
        </section>
      </div>

      <section className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4">
        <h2 className="font-semibold">
          {t("Overall summary")} {!readOnly && <span className="text-red-700">*</span>}
        </h2>
        <textarea
          rows={5}
          maxLength={MAX_SUMMARY_CHARS}
          value={draft.summary}
          readOnly={readOnly}
          onChange={(e) => update((d) => ({ ...d, summary: e.target.value }))}
          placeholder={t("The big picture: what's working, the main things to fix before the audition, and what to practise first.")}
          className="w-full rounded-md border border-zinc-300 px-2.5 py-2 text-sm"
        />
        <p className="text-right text-xs text-zinc-500">
          {draft.summary.length}/{MAX_SUMMARY_CHARS} ({t("at least {n}", { n: MIN_SUMMARY_CHARS })})
        </p>
      </section>

      {!readOnly && (
        <div className="space-y-2">
          {problems.length > 0 && (
            <ul className="list-disc rounded-md bg-red-50 p-3 pl-8 text-sm text-red-800">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={submitting || !ready}
            className="rounded-md bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {submitting ? t("Delivering…") : t("Submit critique to student")}
          </button>
        </div>
      )}
    </div>
  );
}

function Key({ children }: { children: React.ReactNode }) {
  return <kbd className="mx-0.5 rounded border border-zinc-300 bg-white px-1 font-mono text-[11px]">{children}</kbd>;
}

function SaveBadge({ save, readOnly }: { save: SaveState; readOnly: boolean }) {
  const t = useT();
  if (readOnly) return <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-900">{t("Delivered · read only")}</span>;
  const text = {
    saved: save.at
      ? t("Saved {time}", { time: new Date(save.at).toLocaleTimeString(t.locale === "ko" ? "ko-KR" : "en-US", { timeZone: "Asia/Seoul" }) })
      : t("Saved"),
    unsaved: t("Unsaved changes…"),
    saving: t("Saving…"),
    error: t("Not saved: {error}. Retrying…", { error: save.message ?? "" }),
  }[save.status];
  const color = save.status === "error" ? "bg-red-100 text-red-800" : save.status === "saved" ? "bg-zinc-100" : "bg-amber-100 text-amber-900";
  return <span className={`rounded px-2 py-0.5 ${color}`}>{text}</span>;
}
