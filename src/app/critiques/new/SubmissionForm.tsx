"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  FOCUS_TAGS,
  MAX_FOCUS_TAGS,
  MAX_QUESTION_CHARS,
  MAX_SCORE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_SECONDS,
  PRIVACY_VERSION,
  VIDEO_TYPES,
  formatDuration,
} from "@/lib/critiques";
import { createClient } from "@/lib/supabase/client";
import { readVideoDuration, resumableUpload } from "@/lib/upload";
import { acceptPrivacyNotice, createCritiqueRequest } from "./actions";

export type InstrumentOption = { id: number; name: string };

export type PieceOption = {
  id: number;
  label: string;
  instrumentId: number;
  movements: { id: number; number: number; title: string }[];
};

export type InstructorOption = { id: string; name: string };

type Phase =
  | { name: "editing" }
  | { name: "uploading"; score: number; video: number }
  | { name: "saving" };

// Value of the piece dropdown's "not listed" option.
const OTHER_PIECE = "other";

const field = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";
const label = "block space-y-1 text-sm font-medium";

export function SubmissionForm({
  instruments,
  pieces,
  instructors,
  balance,
  userId,
  hasConsent,
}: {
  instruments: InstrumentOption[];
  pieces: PieceOption[];
  instructors: InstructorOption[];
  balance: number;
  userId: string;
  hasConsent: boolean;
}) {
  const [instrumentId, setInstrumentId] = useState("");
  const [pieceId, setPieceId] = useState("");
  const [movementId, setMovementId] = useState("");
  const [focus, setFocus] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [video, setVideo] = useState<{ file: File; duration: number } | null>(null);
  const [score, setScore] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: "editing" });
  const [error, setError] = useState("");

  // Files already in storage, so a failed final step doesn't re-upload them.
  const uploaded = useRef<{ video?: [File, string]; score?: [File, string] }>({});

  const instrumentPieces = pieces.filter((p) => String(p.instrumentId) === instrumentId);
  const piece = pieces.find((p) => String(p.id) === pieceId);
  const busy = phase.name !== "editing";
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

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
      const duration = await readVideoDuration(file);
      if (duration > MAX_VIDEO_SECONDS) {
        return setError(`The video is ${formatDuration(duration)} long; the limit is 15 minutes.`);
      }
      setVideo({ file, duration });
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
    const pieceText = String(form.get("piece_text") ?? "").trim();
    setError("");
    if (!instrumentId) return setError("Choose your instrument.");
    if (!piece && !(pieceId === OTHER_PIECE && pieceText)) {
      return setError("Choose the piece you are playing, or type it in.");
    }
    if (focus.length < 1) return setError("Choose at least one focus tag.");
    if (!video) return setError("Add your performance video.");
    if (balance < 1) return setError("You have no critique credits left.");
    if (!hasConsent && form.get("privacy") !== "on") {
      return setError("Please read and accept the privacy notice.");
    }
    if (!hasConsent) {
      const consent = await acceptPrivacyNotice(PRIVACY_VERSION);
      if (consent.error) return setError(consent.error);
    }

    const id = crypto.randomUUID();
    setPhase({ name: "uploading", score: score ? 0 : 1, video: 0 });

    try {
      // 1. Score PDF (optional): small, so a normal upload is fine.
      let scorePath: string | null = null;
      if (score) {
        scorePath = uploaded.current.score?.[0] === score ? uploaded.current.score[1] : "";
        if (!scorePath) {
          scorePath = `${userId}/${id}.pdf`;
          const { error } = await createClient()
            .storage.from("scores")
            .upload(scorePath, score, { contentType: "application/pdf" });
          if (error) throw error;
          uploaded.current.score = [score, scorePath];
        }
        setPhase((p) => (p.name === "uploading" ? { ...p, score: 1 } : p));
      }

      // 2. Video: resumable, in chunks.
      let videoPath = uploaded.current.video?.[0] === video.file ? uploaded.current.video[1] : "";
      if (!videoPath) {
        const ext = video.file.type === "video/quicktime" ? "mov" : "mp4";
        videoPath = await resumableUpload("performances", `${userId}/${id}.${ext}`, video.file, (f) =>
          setPhase((p) => (p.name === "uploading" ? { ...p, video: f } : p)),
        ).done;
        uploaded.current.video = [video.file, videoPath];
      }

      // 3. Create the request and spend 1 credit (checked again on the server).
      setPhase({ name: "saving" });
      const result = await createCritiqueRequest({
        instrumentId: Number(instrumentId),
        pieceId: piece ? piece.id : null,
        movementId: piece && movementId ? Number(movementId) : null,
        pieceText: piece ? "" : pieceText,
        targetSchools: String(form.get("target_schools") ?? ""),
        auditionDate: String(form.get("audition_date") ?? ""),
        focusTags: focus,
        question,
        videoPath,
        scorePath,
        durationSeconds: Math.round(video.duration * 100) / 100,
        instructorId: String(form.get("instructor_id") ?? "") || null,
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
      <section className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="font-semibold">1. What are you playing?</h2>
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
            <option value="">Choose your instrument…</option>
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
              {instrumentPieces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
              <option value={OTHER_PIECE}>My piece isn&apos;t listed</option>
            </select>
          </label>
        )}
        {pieceId === OTHER_PIECE && (
          <label className={label}>
            <span>Composer, title and movement</span>
            <input
              name="piece_text"
              className={field}
              disabled={busy}
              maxLength={300}
              required
              placeholder="e.g. Ysaÿe, Sonata No. 3 “Ballade”"
            />
          </label>
        )}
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
            <span>Target school(s)</span>
            <input
              name="target_schools"
              className={field}
              disabled={busy}
              maxLength={300}
              required
              placeholder="e.g. 서울대학교, 연세대학교"
            />
          </label>
          <label className={label}>
            <span>Audition date</span>
            <input name="audition_date" type="date" min={today} className={field} disabled={busy} required />
          </label>
        </div>
      </section>

      <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="font-semibold">2. What should the instructor focus on?</h2>
        <p className="text-sm text-zinc-600">Pick 1 to {MAX_FOCUS_TAGS}.</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {FOCUS_TAGS.map(([value, text]) => (
            <label key={value} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={focus.includes(value)}
                onChange={() => toggleFocus(value)}
                disabled={busy || (!focus.includes(value) && focus.length >= MAX_FOCUS_TAGS)}
              />
              {text}
            </label>
          ))}
        </div>
        <label className={label}>
          <span>Question for the instructor (optional)</span>
          <textarea
            rows={3}
            maxLength={MAX_QUESTION_CHARS}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className={field}
            disabled={busy}
            placeholder="e.g. I struggle with the shift in bar 37."
          />
          <span className="block text-right text-xs font-normal text-zinc-500">
            {question.length}/{MAX_QUESTION_CHARS}
          </span>
        </label>
      </section>

      <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="font-semibold">3. Who should critique it?</h2>
        <label className={label}>
          <span>Instructor</span>
          <select name="instructor_id" className={field} disabled={busy} defaultValue="">
            <option value="">Any available instructor</option>
            {instructors.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-zinc-600">
          A chosen instructor is assigned right away. Otherwise the VirtuosoConnect team assigns
          one. Feedback is due within 5 business days of assignment.
        </p>
      </section>

      <section className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="font-semibold">4. Your recording</h2>
        <div className="rounded-md bg-zinc-50 p-3 text-sm text-zinc-700">
          <p className="font-medium">Before you record</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>Put the phone about 2 m away, in landscape, with both hands and the instrument visible.</li>
            <li>Record in a quiet room. Turn off any &quot;noise reduction&quot; or &quot;voice&quot; mode.</li>
            <li>Play straight through without stopping, as in the real audition.</li>
          </ul>
        </div>
        <label className={label}>
          <span>Performance video (MP4 or MOV, up to 15 minutes and 2 GB)</span>
          <input
            type="file"
            accept="video/mp4,video/quicktime"
            className="block text-sm"
            onChange={(e) => pickVideo(e.target.files?.[0])}
            disabled={busy}
          />
        </label>
        {video && <p className="text-sm text-zinc-700">Length {formatDuration(video.duration)}</p>}
        <label className={label}>
          <span>Score (optional, PDF up to 20 MB)</span>
          <input
            type="file"
            accept="application/pdf"
            className="block text-sm"
            onChange={(e) => pickScore(e.target.files?.[0])}
            disabled={busy}
          />
        </label>
      </section>

      {!hasConsent && (
        <label className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-white p-4 text-sm">
          <input type="checkbox" name="privacy" className="mt-0.5" disabled={busy} />
          <span>
            I agree that my video and the details above are stored privately and shared only with my
            instructor and the VirtuosoConnect team, as described in the{" "}
            <Link href="/privacy" target="_blank" className="underline">
              privacy notice
            </Link>
            .
          </span>
        </label>
      )}

      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {phase.name === "uploading" && (
        <div className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4 text-sm">
          {score && <Progress label="Score" value={phase.score} />}
          <Progress label="Video" value={phase.video} />
          <p className="text-zinc-600">
            Keep this page open. If your connection drops, the upload continues on its own.
          </p>
        </div>
      )}

      <div className="flex items-center gap-4">
        <button
          disabled={busy}
          className="rounded-md bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {phase.name === "uploading"
            ? "Uploading…"
            : phase.name === "saving"
              ? "Submitting…"
              : "Submit (1 credit)"}
        </button>
        <span className="text-sm text-zinc-600">You have {balance} credit{balance === 1 ? "" : "s"}.</span>
      </div>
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
