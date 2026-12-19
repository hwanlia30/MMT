"use client";

import { useRef, useState } from "react";
import { VideoPlayer, type VideoPlayerHandle } from "@/components/VideoPlayer";
import { VIDEO_TYPES, formatDuration } from "@/lib/critiques";
import { formatRange } from "@/lib/segments";
import { readVideoDuration, resumableUpload } from "@/lib/upload";
import type { InstrumentOption, PieceOption } from "@/app/critiques/new/SubmissionForm";
import { submitLibraryVideo } from "../actions";

type Chapter = { key: string; in_ms: number; out_ms: number; title: string; note: string };

const field = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";
const label = "block space-y-1 text-sm font-medium";
const OTHER_PIECE = "other";
const MAX_LIBRARY_BYTES = 2 * 1024 ** 3;

export function LibraryUploadForm({
  instruments,
  pieces,
  userId,
}: {
  instruments: InstrumentOption[];
  pieces: PieceOption[];
  userId: string;
}) {
  const player = useRef<VideoPlayerHandle>(null);
  const [instrumentId, setInstrumentId] = useState("");
  const [pieceId, setPieceId] = useState("");
  const [movementId, setMovementId] = useState("");
  const [video, setVideo] = useState<{ file: File; duration: number; url: string } | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [markIn, setMarkIn] = useState<number | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const busy = progress !== null;
  const piece = pieces.find((p) => String(p.id) === pieceId);

  async function pickVideo(file: File | undefined) {
    setError("");
    setVideo(null);
    setChapters([]);
    if (!file) return;
    if (!VIDEO_TYPES.includes(file.type)) return setError("The video must be an MP4 or MOV file.");
    if (file.size > MAX_LIBRARY_BYTES) return setError("The video must be 2 GB or smaller.");
    try {
      const duration = await readVideoDuration(file);
      if (duration > 3600) return setError("Library videos can be at most 60 minutes long.");
      setVideo({ file, duration, url: URL.createObjectURL(file) });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const now = () => Math.round(player.current?.nowMs() ?? 0);
  function addChapter() {
    const end = now();
    const start = markIn ?? Math.max(0, end - 10_000);
    setChapters((cs) =>
      [...cs, { key: crypto.randomUUID(), in_ms: Math.min(start, end), out_ms: Math.max(start, end), title: "", note: "" }].sort(
        (a, b) => a.in_ms - b.in_ms,
      ),
    );
    setMarkIn(null);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    if (!instrumentId) return setError("Choose the instrument.");
    const pieceText = String(form.get("piece_text") ?? "").trim();
    if (!piece && !(pieceId === OTHER_PIECE && pieceText)) return setError("Choose the piece, or type it in.");
    if (!video) return setError("Add your performance video.");
    if (chapters.some((c) => !c.title.trim())) return setError("Give every chapter a title.");
    if (form.get("rights") !== "on") return setError("Confirm you have the right to share this recording.");

    setProgress(0);
    try {
      const ext = video.file.type === "video/quicktime" ? "mov" : "mp4";
      const path = await resumableUpload("library", `${userId}/${crypto.randomUUID()}.${ext}`, video.file, setProgress).done;
      const result = await submitLibraryVideo({
        instrumentId: Number(instrumentId),
        pieceId: piece ? piece.id : null,
        movementId: piece && movementId ? Number(movementId) : null,
        pieceText: piece ? "" : pieceText,
        title: String(form.get("title") ?? ""),
        explanation: String(form.get("explanation") ?? ""),
        videoPath: path,
        durationSeconds: Math.round(video.duration * 100) / 100,
        rightsConfirmed: true,
        chapters: chapters.map(({ in_ms, out_ms, title, note }) => ({ in_ms, out_ms, title: title.trim(), note })),
      });
      setError(result.error);
    } catch (e) {
      setError(`Upload stopped: ${(e as Error).message}. Press "Send for review" again to continue.`);
    }
    setProgress(null);
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <section className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="font-semibold">1. The piece</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            <span>Instrument</span>
            <select
              className={field}
              value={instrumentId}
              onChange={(e) => {
                setInstrumentId(e.target.value);
                setPieceId("");
                setMovementId("");
              }}
              disabled={busy}
              required
            >
              <option value="">Choose…</option>
              {instruments.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
          {instrumentId && (
            <label className={label}>
              <span>Piece</span>
              <select className={field} value={pieceId} onChange={(e) => { setPieceId(e.target.value); setMovementId(""); }} disabled={busy} required>
                <option value="">Choose a piece…</option>
                {pieces
                  .filter((p) => String(p.instrumentId) === instrumentId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                <option value={OTHER_PIECE}>Not listed</option>
              </select>
            </label>
          )}
          {pieceId === OTHER_PIECE && (
            <label className={label}>
              <span>Composer, title and movement</span>
              <input name="piece_text" className={field} maxLength={300} disabled={busy} required />
            </label>
          )}
          {piece && piece.movements.length > 0 && (
            <label className={label}>
              <span>Movement</span>
              <select className={field} value={movementId} onChange={(e) => setMovementId(e.target.value)} disabled={busy}>
                <option value="">Whole piece</option>
                {piece.movements.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.number}. {m.title}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <label className={label}>
          <span>Title</span>
          <input name="title" className={field} maxLength={200} disabled={busy} required placeholder="e.g. Ciaccona, opening chords and first variation" />
        </label>
        <label className={label}>
          <span>How you shape it</span>
          <textarea
            name="explanation"
            rows={5}
            maxLength={5000}
            className={field}
            disabled={busy}
            required
            placeholder="Explain your phrasing choices, not only the notes: where the line leans, where you breathe, how you voice the chords…"
          />
        </label>
      </section>

      <section className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="font-semibold">2. Your performance and its chapters</h2>
        <input type="file" accept="video/mp4,video/quicktime" aria-label="Performance video" className="block text-sm" onChange={(e) => pickVideo(e.target.files?.[0])} disabled={busy} />
        {video && (
          <>
            <p className="text-sm text-zinc-600">Length {formatDuration(video.duration)}. Play it below and mark the passages you want to explain.</p>
            <VideoPlayer ref={player} src={video.url} />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <button type="button" onClick={() => setMarkIn(now())} className="rounded border border-zinc-300 px-2 py-1 hover:bg-zinc-100" disabled={busy}>
                Mark chapter start
              </button>
              <button type="button" onClick={addChapter} className="rounded border border-zinc-300 px-2 py-1 hover:bg-zinc-100" disabled={busy}>
                {markIn === null ? "Add chapter (last 10 s)" : "Mark end and add chapter"}
              </button>
              {markIn !== null && <span className="text-emerald-700">Start marked, play to the end of the passage</span>}
            </div>
            <ul className="space-y-2">
              {chapters.map((c, i) => (
                <li key={c.key} className="grid gap-2 rounded-md border border-zinc-200 p-2 sm:grid-cols-[8rem_1fr_2fr_auto]">
                  <span className="font-mono text-xs leading-8">{formatRange({ inMs: c.in_ms, outMs: c.out_ms })}</span>
                  <input
                    aria-label={`Chapter ${i + 1} title`}
                    value={c.title}
                    maxLength={120}
                    placeholder="Title, e.g. bars 24–40"
                    onChange={(e) => setChapters((cs) => cs.map((x) => (x.key === c.key ? { ...x, title: e.target.value } : x)))}
                    className="rounded border border-zinc-300 px-2 py-1 text-sm"
                  />
                  <input
                    aria-label={`Chapter ${i + 1} note`}
                    value={c.note}
                    maxLength={1000}
                    placeholder="Your phrasing note"
                    onChange={(e) => setChapters((cs) => cs.map((x) => (x.key === c.key ? { ...x, note: e.target.value } : x)))}
                    className="rounded border border-zinc-300 px-2 py-1 text-sm"
                  />
                  <button type="button" onClick={() => setChapters((cs) => cs.filter((x) => x.key !== c.key))} className="text-xs text-red-700">
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <label className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-white p-4 text-sm">
        <input type="checkbox" name="rights" className="mt-0.5" disabled={busy} />
        <span>I recorded this performance myself (or have permission) and have the right to share it on VirtuosoConnect.</span>
      </label>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {progress !== null && (
        <div className="rounded-lg border border-zinc-200 bg-white p-4 text-sm">
          Uploading {Math.round(progress * 100)}%
          <div className="mt-1 h-2 rounded bg-zinc-100">
            <div className="h-2 rounded bg-zinc-900" style={{ width: `${progress * 100}%` }} />
          </div>
        </div>
      )}
      <button disabled={busy} className="rounded-md bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50">
        {busy ? "Uploading…" : "Send for review"}
      </button>
      <p className="text-xs text-zinc-500">The VirtuosoConnect team reviews each video before students can see it.</p>
    </form>
  );
}
