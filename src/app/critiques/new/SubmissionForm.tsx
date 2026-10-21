"use client";

import { useEffect, useRef, useState } from "react";
import {
  FOCUS_AREAS,
  MAX_FOCUS_AREAS,
  MAX_SCORE_BYTES,
  MAX_VIDEO_BYTES,
  VIDEO_TYPES,
  creditsFor,
  formatDuration,
} from "@/lib/critiques";
import { createClient } from "@/lib/supabase/client";
import { readVideoDuration, resumableUpload } from "@/lib/upload";
import { createCritiqueRequest } from "./actions";

export type PieceOption = {
  id: number;
  label: string;
  instrument: string;
  movements: { id: number; number: number; title: string }[];
};

type Phase =
  | { name: "editing" }
  | { name: "uploading"; score: number; video: number }
  | { name: "saving" };

const field = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";
const label = "block space-y-1 text-sm font-medium";

export function SubmissionForm({
  pieces,
  balance,
  userId,
}: {
  pieces: PieceOption[];
  balance: number;
  userId: string;
}) {
  const [pieceId, setPieceId] = useState("");
  const [movementId, setMovementId] = useState("");
  const [focus, setFocus] = useState<string[]>([]);
  const [video, setVideo] = useState<{ file: File; duration: number } | null>(null);
  const [score, setScore] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: "editing" });
  const [error, setError] = useState("");

  // Files already in storage, so a failed final step doesn't re-upload them.
  const uploaded = useRef<{ video?: [File, string]; score?: [File, string] }>({});

  const piece = pieces.find((p) => String(p.id) === pieceId);
  const credits = video ? creditsFor(video.duration) : 0;
  const busy = phase.name !== "editing";

  // Warn before closing the tab mid-upload.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  async function pickVideo(file: File | undefined) {
    setVideo(null);
    setError("");
    if (!file) return;
    if (!VIDEO_TYPES.includes(file.type)) return setError("The video must be an MP4 or MOV file.");
    if (file.size > MAX_VIDEO_BYTES) return setError("The video must be 2 GB or smaller.");
    try {
      setVideo({ file, duration: await readVideoDuration(file) });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function pickScore(file: File | undefined) {
    setScore(null);
    setError("");
    if (!file) return;
    if (file.type !== "application/pdf") return setError("The score must be a PDF.");
    if (file.size > MAX_SCORE_BYTES) return setError("The score PDF must be 20 MB or smaller.");
    setScore(file);
  }

  function toggleFocus(value: string) {
    setFocus((f) => (f.includes(value) ? f.filter((v) => v !== value) : [...f, value]));
  }

  // A plain submit handler, not a form action: React holds back state updates
  // made inside an action until it finishes, which would hide the progress bar.
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    if (!piece) return setError("Choose the piece you are playing.");
    if (focus.length < 1) return setError("Choose at least one focus area.");
    if (!video || !score) return setError("Add both the performance video and the score PDF.");
    if (credits > balance) return setError(`This video needs ${credits} credits; you have ${balance}.`);

    const id = crypto.randomUUID();
    setPhase({ name: "uploading", score: 0, video: 0 });

    try {
      // 1. Score PDF: small, so a normal upload is fine.
      let scorePath = uploaded.current.score?.[0] === score ? uploaded.current.score[1] : "";
      if (!scorePath) {
        scorePath = `${userId}/${id}.pdf`;
        const { error } = await createClient()
          .storage.from("scores")
          .upload(scorePath, score, { contentType: "application/pdf" });
        if (error) throw error;
        uploaded.current.score = [score, scorePath];
      }
      setPhase((p) => (p.name === "uploading" ? { ...p, score: 1 } : p));

      // 2. Video: resumable, in chunks.
      let videoPath = uploaded.current.video?.[0] === video.file ? uploaded.current.video[1] : "";
      if (!videoPath) {
        const ext = video.file.type === "video/quicktime" ? "mov" : "mp4";
        videoPath = await resumableUpload("performances", `${userId}/${id}.${ext}`, video.file, (f) =>
          setPhase((p) => (p.name === "uploading" ? { ...p, video: f } : p)),
        ).done;
        uploaded.current.video = [video.file, videoPath];
      }

      // 3. Create the request and charge credits (checked again on the server).
      setPhase({ name: "saving" });
      const result = await createCritiqueRequest({
        pieceId: piece.id,
        movementId: movementId ? Number(movementId) : null,
        focusAreas: focus,
        targetSchool: String(form.get("target_school") ?? ""),
        auditionDate: String(form.get("audition_date") ?? ""),
        notes: String(form.get("notes") ?? ""),
        videoPath,
        scorePath,
        durationSeconds: Math.round(video.duration * 100) / 100,
      });
      // On success the action redirects, so we only get here on failure.
      setError(result.error);
    } catch (e) {
      setError(
        `Upload stopped: ${(e as Error).message}. Press "Submit" again to continue from where it stopped.`,
      );
    }
    setPhase({ name: "editing" });
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <section className="rounded-lg border border-zinc-200 bg-white p-6 space-y-4">
        <h2 className="font-semibold">1. What are you playing?</h2>
        <label className={label}>
          <span>Piece</span>
          <select
            className={field}
            value={pieceId}
            onChange={(e) => {
              setPieceId(e.target.value);
              setMovementId("");
            }}
            disabled={busy}
            required
          >
            <option value="">Choose a piece…</option>
            {[...new Set(pieces.map((p) => p.instrument))].map((instrument) => (
              <optgroup key={instrument} label={instrument}>
                {pieces
                  .filter((p) => p.instrument === instrument)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        {piece && piece.movements.length > 0 && (
          <label className={label}>
            <span>Movement</span>
            <select
              className={field}
              value={movementId}
              onChange={(e) => setMovementId(e.target.value)}
              disabled={busy}
            >
              <option value="">Whole piece / several movements</option>
              {piece.movements.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.number}. {m.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            <span>Target school (optional)</span>
            <input name="target_school" className={field} disabled={busy} placeholder="e.g. 서울대학교" />
          </label>
          <label className={label}>
            <span>Audition date (optional)</span>
            <input name="audition_date" type="date" className={field} disabled={busy} />
          </label>
        </div>
      </section>

      <section className="rounded-lg border border-zinc-200 bg-white p-6 space-y-3">
        <h2 className="font-semibold">2. What should the instructor focus on?</h2>
        <p className="text-sm text-zinc-600">Pick up to {MAX_FOCUS_AREAS}.</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {FOCUS_AREAS.map(([value, text]) => (
            <label key={value} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={focus.includes(value)}
                onChange={() => toggleFocus(value)}
                disabled={busy || (!focus.includes(value) && focus.length >= MAX_FOCUS_AREAS)}
              />
              {text}
            </label>
          ))}
        </div>
        <label className={label}>
          <span>Anything else? (optional)</span>
          <textarea
            name="notes"
            rows={3}
            maxLength={2000}
            className={field}
            disabled={busy}
            placeholder="e.g. I struggle with the shift in bar 37."
          />
        </label>
      </section>

      <section className="rounded-lg border border-zinc-200 bg-white p-6 space-y-4">
        <h2 className="font-semibold">3. Your recording and score</h2>
        <div className="rounded-md bg-zinc-50 p-3 text-sm text-zinc-700">
          <p className="font-medium">Before you record</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>Put the phone about 2 m away, in landscape, with both hands and the instrument visible.</li>
            <li>Record in a quiet room. Turn off any &quot;noise reduction&quot; or &quot;voice&quot; mode.</li>
            <li>Play straight through without stopping, as in the real audition.</li>
          </ul>
        </div>
        <label className={label}>
          <span>Performance video (MP4 or MOV, up to 2 GB)</span>
          <input
            type="file"
            accept="video/mp4,video/quicktime"
            className="block text-sm"
            onChange={(e) => pickVideo(e.target.files?.[0])}
            disabled={busy}
          />
        </label>
        {video && (
          <p className="text-sm text-zinc-700">
            Length {formatDuration(video.duration)} · costs{" "}
            <strong>
              {credits} credit{credits > 1 ? "s" : ""}
            </strong>{" "}
            (1 credit per 8 minutes) · you have {balance}
          </p>
        )}
        <label className={label}>
          <span>Score (PDF, up to 20 MB)</span>
          <input
            type="file"
            accept="application/pdf"
            className="block text-sm"
            onChange={(e) => pickScore(e.target.files?.[0])}
            disabled={busy}
          />
        </label>
      </section>

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {phase.name === "uploading" && (
        <div className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4 text-sm">
          <Progress label="Score" value={phase.score} />
          <Progress label="Video" value={phase.video} />
          <p className="text-zinc-600">
            Keep this page open. If your connection drops, the upload continues on its own.
          </p>
        </div>
      )}

      <button
        disabled={busy || (video !== null && credits > balance)}
        className="rounded-md bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
      >
        {phase.name === "uploading"
          ? "Uploading…"
          : phase.name === "saving"
            ? "Submitting…"
            : `Submit${credits ? ` (${credits} credit${credits > 1 ? "s" : ""})` : ""}`}
      </button>
    </form>
  );
}

function Progress({ label, value }: { label: string; value: number }) {
  const pct = Math.round(value * 100);
  return (
    <div>
      <div className="flex justify-between">
        <span>{label}</span>
        <span>{pct}%</span>
      </div>
      <div className="mt-1 h-2 rounded bg-zinc-100">
        <div className="h-2 rounded bg-zinc-900 transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
