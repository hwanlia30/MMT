"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import { VerifiedBadge } from "@/components/teacher/VerifiedBadge";
import { useEffect, useRef, useState } from "react";
import {
  FOCUS_TAGS,
  GOALS,
  MAX_FOCUS_TAGS,
  MAX_REQUEST_CHARS,
  MAX_SCORE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_SECONDS,
  PRIVACY_VERSION,
  VIDEO_TYPES,
  formatDuration,
} from "@/lib/critiques";
import { PieceFields, type PieceValue } from "@/components/PieceFields";
import type { Fx } from "@/lib/currency";
import { Won } from "@/components/pricing/Won";
import { PRICE_TIERS, lengthFor, priceFor, tokenText, tokensFor, type TeacherPrices } from "@/lib/pricing";
import { formatPieceText, type ComposerName } from "@/lib/composers";
import { createClient } from "@/lib/supabase/client";
import { readVideoDuration, resumableUpload } from "@/lib/upload";
import { acceptPrivacyNotice, createCritiqueRequest } from "./actions";

export type InstrumentOption = { id: number; name: string };

export type InstructorOption = {
  id: string;
  name: string;
  instrumentIds: number[];
  rating: string | null;
  prices: TeacherPrices | null;
  verifiedYear: number | null;
};

type Phase =
  | { name: "editing" }
  | { name: "uploading"; score: number; video: number }
  | { name: "saving" };

const field = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";
const label = "block space-y-1 text-sm font-medium";

export function SubmissionForm({
  instruments,
  composers,
  instructors,
  balance,
  hasConsent,
  initial,
  fx,
}: {
  instruments: InstrumentOption[];
  composers: ComposerName[];
  instructors: InstructorOption[];
  balance: number;
  hasConsent: boolean;
  initial: { instrumentId?: string; instructorId?: string; composer?: string; title?: string; movement?: string };
  fx: Fx;
}) {
  const t = useT();
  const [instrumentId, setInstrumentId] = useState(initial.instrumentId ?? "");
  const [piece, setPiece] = useState<PieceValue>({
    composer: initial.composer ?? "",
    title: initial.title ?? "",
    movement: initial.movement ?? "",
  });
  const [planTeacher, setPlanTeacher] = useState(initial.instructorId ?? "");
  const [focus, setFocus] = useState<string[]>([]);
  const [request, setRequest] = useState("");
  const [anonymous, setAnonymous] = useState(true);
  const [video, setVideo] = useState<{ file: File; duration: number } | null>(null);
  const [score, setScore] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: "editing" });
  const [error, setError] = useState("");

  // Files already in storage, so a failed final step doesn't re-upload them.
  const uploaded = useRef<{ video?: [File, string]; score?: [File, string] }>({});

  const teachers = instructors.filter((tc) => tc.instrumentIds.includes(Number(instrumentId)));
  // The price follows the recording's length (e.g. 6 minutes uses the 10-minute price).
  const chosen = teachers.find((tc) => tc.id === planTeacher) ?? null;
  const length = video ? lengthFor(video.duration) : null;
  const price = chosen?.prices && length ? priceFor(chosen.prices, length) : null;
  const cost = price ? tokensFor(price) : null;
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
    if (!VIDEO_TYPES.includes(file.type)) return setError(t("The video must be an MP4 or MOV file."));
    if (file.size > MAX_VIDEO_BYTES) return setError(t("The video must be 2 GB or smaller."));
    try {
      const duration = await readVideoDuration(file);
      if (duration > MAX_VIDEO_SECONDS) {
        return setError(t("The video is {time} long; the limit is 15 minutes.", { time: formatDuration(duration) }));
      }
      setVideo({ file, duration });
    } catch (e) {
      setError(t((e as Error).message));
    }
  }

  function pickScore(file: File | undefined) {
    setScore(null);
    setError("");
    if (!file) return;
    if (file.type !== "application/pdf") return setError(t("The score must be a PDF."));
    if (file.size > MAX_SCORE_BYTES) return setError(t("The score PDF must be 20 MB or smaller."));
    setScore(file);
  }

  function toggle(list: string[], value: string, max: number) {
    return list.includes(value) ? list.filter((v) => v !== value) : list.length < max ? [...list, value] : list;
  }

  // A plain submit handler, not a form action: React holds back state updates
  // made inside an action until it finishes, which would hide the progress bar.
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    if (!instrumentId) return setError(t("Choose your instrument."));
    if (!piece.composer.trim()) return setError(t("Type the composer."));
    if (!piece.title.trim()) return setError(t("Type the piece you are playing."));
    if (!String(form.get("goal") ?? "")) return setError(t("Choose what you are preparing for."));
    if (!request.trim()) return setError(t("Write your request: what should the teacher focus on?"));
    if (focus.length < 1) return setError(t("Choose at least one focus tag."));
    if (anonymous && form.get("face_out") !== "on") {
      return setError(t("Confirm your face is out of the frame, or turn off anonymous sending."));
    }
    if (!video) return setError(t("Add your performance video."));
    if (!chosen) return setError(t("Choose a teacher."));
    if (!cost) return setError(t("This teacher hasn't set their prices yet. Choose another teacher."));
    if (balance < cost) return setError(t("This critique uses {cost}; you have {balance}.", { cost: tokenText(cost, t), balance: tokenText(balance, t) }));
    if (!hasConsent && form.get("privacy") !== "on") {
      return setError(t("Please read and accept the privacy notice."));
    }
    if (!hasConsent) {
      const consent = await acceptPrivacyNotice(PRIVACY_VERSION);
      if (consent.error) return setError(t(consent.error));
    }

    setPhase({ name: "uploading", score: score ? 0 : 1, video: 0 });
    try {
      // Files get random names: nothing in the path identifies the student.
      let scorePath: string | null = null;
      if (score) {
        scorePath = uploaded.current.score?.[0] === score ? uploaded.current.score[1] : "";
        if (!scorePath) {
          scorePath = `${crypto.randomUUID()}.pdf`;
          const { error } = await createClient()
            .storage.from("scores")
            .upload(scorePath, score, { contentType: "application/pdf" });
          if (error) throw error;
          uploaded.current.score = [score, scorePath];
        }
        setPhase((p) => (p.name === "uploading" ? { ...p, score: 1 } : p));
      }

      let videoPath = uploaded.current.video?.[0] === video.file ? uploaded.current.video[1] : "";
      if (!videoPath) {
        const ext = video.file.type === "video/quicktime" ? "mov" : "mp4";
        videoPath = await resumableUpload("performances", `${crypto.randomUUID()}.${ext}`, video.file, (f) =>
          setPhase((p) => (p.name === "uploading" ? { ...p, video: f } : p)),
        ).done;
        uploaded.current.video = [video.file, videoPath];
      }

      setPhase({ name: "saving" });
      const result = await createCritiqueRequest({
        kind: "plan",
        instrumentId: Number(instrumentId),
        pieceId: null,
        movementId: null,
        pieceText: formatPieceText(piece.composer, piece.title, piece.movement),
        goal: String(form.get("goal")),
        specialRequest: request,
        targetSchools: String(form.get("target_schools") ?? ""),
        auditionDate: String(form.get("audition_date") ?? ""),
        focusTags: focus,
        videoPath,
        scorePath,
        durationSeconds: Math.round(video.duration * 100) / 100,
        isAnonymous: anonymous,
        instructorIds: [chosen.id],
      });
      // On success the action redirects, so we only get here on failure.
      setError(t(result.error));
    } catch (e) {
      setError(t("Upload stopped: {error}. Press \"Send\" again to continue from where it stopped.", { error: (e as Error).message }));
    }
    setPhase({ name: "editing" });
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white p-4 text-sm">
        <span>
          {t("Each teacher sets their price by recording length (1 token = ₩100).")}{" "}
          {t("You have {tokens}.", { tokens: tokenText(balance, t) })}{" "}
          <Link href="/tokens" target="_blank" className="font-medium underline">
            {t("Buy tokens")}
          </Link>
        </span>
        <Link href="/teachers" target="_blank" className="underline">
          {t("Browse musicians")}
        </Link>
      </div>

      <section className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="font-semibold">{t("1. What are you playing?")}</h2>
        <label className={label}>
          <span>{t("Instrument")}</span>
          <select
            className={field}
            value={instrumentId}
            onChange={(e) => {
              setInstrumentId(e.target.value);
              setPlanTeacher("");
            }}
            disabled={busy}
            required
          >
            <option value="">{t("Choose your instrument…")}</option>
            {instruments.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </label>
        <PieceFields composers={composers} value={piece} onChange={setPiece} disabled={busy} />
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={label}>
            <span>{t("Preparing for")}</span>
            <select name="goal" className={field} disabled={busy} required defaultValue="">
              <option value="" disabled>
                {t("Choose…")}
              </option>
              {GOALS.map(([value, text]) => (
                <option key={value} value={value}>
                  {t(text)}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            <span>{t("Target school or program (optional)")}</span>
            <input name="target_schools" className={field} disabled={busy} maxLength={300} placeholder={t("e.g. Seoul National University")} />
          </label>
          <label className={label}>
            <span>{t("Date (optional)")}</span>
            <input name="audition_date" type="date" min={today} className={field} disabled={busy} />
          </label>
        </div>
      </section>

      <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="font-semibold">{t("2. Your request")}</h2>
        <label className={label}>
          <span>{t("What should the teacher focus on?")}</span>
          <textarea
            rows={3}
            maxLength={MAX_REQUEST_CHARS}
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            className={field}
            disabled={busy}
            required
            placeholder={t("e.g. Is my phrasing in bars 1–8 convincing for a jury? The shift in bar 37 feels insecure.")}
          />
          <span className="block text-right text-xs font-normal text-zinc-500">
            {request.length}/{MAX_REQUEST_CHARS}
          </span>
        </label>
        <p className="text-sm text-zinc-600">{t("Focus tags: pick 1 to {n}.", { n: MAX_FOCUS_TAGS })}</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {FOCUS_TAGS.map(([value, text]) => (
            <label key={value} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={focus.includes(value)}
                onChange={() => setFocus((f) => toggle(f, value, MAX_FOCUS_TAGS))}
                disabled={busy || (!focus.includes(value) && focus.length >= MAX_FOCUS_TAGS)}
              />
              {t(text)}
            </label>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="font-semibold">{t("3. Choose a teacher")}</h2>
        {!instrumentId ? (
          <p className="text-sm text-zinc-600">{t("Choose your instrument first.")}</p>
        ) : teachers.length === 0 ? (
          <p className="text-sm text-zinc-600">{t("No teachers for this instrument yet.")}</p>
        ) : (
          <div className="space-y-2">
            {teachers.map((tc) => (
              <label
                key={tc.id}
                className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border p-3 text-sm ${
                  planTeacher === tc.id ? "border-zinc-900 bg-zinc-50" : "border-zinc-200"
                } ${tc.prices ? "" : "opacity-60"}`}
              >
                <input
                  type="radio"
                  name="teacher"
                  checked={planTeacher === tc.id}
                  onChange={() => setPlanTeacher(tc.id)}
                  disabled={busy || !tc.prices}
                />
                <span className="font-medium">{tc.name}</span>
                {tc.verifiedYear && <VerifiedBadge badge={{ verified_year: tc.verifiedYear }} />}
                {tc.rating && <span className="text-zinc-500">★ {tc.rating}</span>}
                <Link href={`/teachers/${tc.id}`} target="_blank" className="text-xs text-zinc-500 underline">
                  {t("portfolio")}
                </Link>
                <span className="basis-full pl-6 text-xs text-zinc-600">
                  {tc.prices
                    ? PRICE_TIERS.map((tier) => (
                        <span key={tier.minutes} className={length === tier.minutes ? "font-semibold text-zinc-900" : ""}>
                          {tier.minutes > 5 ? " · " : ""}
                          {t("{n} min", { n: tier.minutes })} <Won won={priceFor(tc.prices!, tier.minutes)} fx={fx} short />
                        </span>
                      ))
                    : t("Prices not set yet")}
                </span>
              </label>
            ))}
          </div>
        )}
        <p className="text-sm text-zinc-600">
          {t("Feedback is due within 5 business days.")}{" "}
          <Link href="/teachers" target="_blank" className="underline">
            {t("Browse musicians")}
          </Link>
        </p>
      </section>

      <section className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="font-semibold">{t("4. Your recording")}</h2>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={anonymous}
            onChange={(e) => setAnonymous(e.target.checked)}
            disabled={busy}
            className="mt-0.5"
          />
          <span>
            <span className="font-medium">{t("Send anonymously")}</span>{" "}
            {t("(recommended). The teacher sees only a student code, your instrument, piece, goal and request, never your name. A teacher might still recognise your playing.")}
          </span>
        </label>
        <div className="rounded-md bg-zinc-50 p-3 text-sm text-zinc-700">
          <p className="font-medium">{t("Before you record")}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {anonymous && <li>{t("Frame the shot so your face is not visible: hands, instrument and posture only.")}</li>}
            <li>{t("Put the phone about 2 m away, in landscape, with both hands and the instrument visible.")}</li>
            <li>{t("Record in a quiet room. Turn off any \"noise reduction\" or \"voice\" mode.")}</li>
            <li>{t("Play straight through without stopping, as in the real audition.")}</li>
          </ul>
        </div>
        {anonymous && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="face_out" disabled={busy} />
            {t("My face is not visible in this video.")}
          </label>
        )}
        <label className={label}>
          <span>{t("Performance video (MP4 or MOV, up to 15 minutes and 2 GB)")}</span>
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
            {price && chosen ? (
              <>
                {t("Length {time}: uses the up-to-{n}-minute price of {name}:", { time: formatDuration(video.duration), n: length!, name: chosen.name })}{" "}
                <strong>
                  <Won won={price} fx={fx} />
                </strong>{" "}
                ({tokenText(cost!, t)}).
              </>
            ) : (
              t("Length {time}: uses the up-to-{n}-minute price. Choose a teacher to see the price.", { time: formatDuration(video.duration), n: length! })
            )}
          </p>
        )}
        <label className={label}>
          <span>{t("Score (optional, PDF up to 20 MB)")}</span>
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
            {t("I agree that my video and the details above are stored privately and shared only with the teacher(s) I send it to and the VirtuosoConnect team, as described in the privacy notice.")}{" "}
            <Link href="/privacy" target="_blank" className="underline">
              {t("Read the privacy notice")}
            </Link>
          </span>
        </label>
      )}

      {error && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error}
          {/token/i.test(error) || /토큰/.test(error) ? (
            <>
              {" "}
              <Link href="/tokens" target="_blank" className="font-medium underline">
                {t("Buy tokens")}
              </Link>
            </>
          ) : null}
        </p>
      )}

      {phase.name === "uploading" && (
        <div className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4 text-sm">
          {score && <Progress label={t("Score")} value={phase.score} />}
          <Progress label={t("Video")} value={phase.video} />
          <p className="text-zinc-600">{t("Keep this page open. If your connection drops, the upload continues on its own.")}</p>
        </div>
      )}

      <button
        disabled={busy}
        className="rounded-md bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
      >
        {phase.name === "uploading"
          ? t("Uploading…")
          : phase.name === "saving"
            ? t("Sending…")
            : cost
              ? t("Send ({tokens})", { tokens: tokenText(cost, t) })
              : t("Send")}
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
