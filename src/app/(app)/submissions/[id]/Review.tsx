"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ReportButton } from "@/components/ReportButton";
import { VideoPlayer, type VideoPlayerHandle } from "@/components/VideoPlayer";
import { STATUS_LABELS, focusLabel, formatKst } from "@/lib/critiques";
import { KEEP_LEARNING_CRITIQUES, tokenText } from "@/lib/pricing";
import { minutesText } from "@/lib/profile";
import { TAG_COLORS, UNTAGGED_COLOR, formatRange, isPoint, type Segment } from "@/lib/segments";
import { withdrawRequest } from "@/app/(app)/critiques/actions";
import { continueWithTeacher, declineTeacher, rateCritique } from "./actions";

export type ReviewCritique = {
  requestId: string;
  status: string;
  dueAt: string | null;
  teacherId: string | null;
  teacherName: string;
  delivered: boolean;
  summary: string;
  studioSeconds: number | null; // shown only once the teacher has enough delivered critiques
  topPriorityIds: string[];
  rating: number | null;
  ratingComment: string | null;
  matched: boolean;
  choice: "keep" | "switch" | null;
  keepTokens: number | null; // tokens to keep learning with this teacher
  segments: (Segment & { demoUrl: string | null })[];
};

// The student's review (PRD: compare view): their own video with the selected
// passage looping, that teacher's demo beside it, and every teacher's critique
// side by side below.
// What the student needs to decide whether to keep a teacher.
type ChoiceContext = { tokens: number; instrumentId: number };

export function Review({
  videoUrl,
  critiques,
  tokens,
  instrumentId,
}: {
  videoUrl: string;
  critiques: ReviewCritique[];
} & ChoiceContext) {
  const player = useRef<VideoPlayerHandle>(null);
  const demo = useRef<HTMLVideoElement>(null);
  const [selected, setSelected] = useState<{ critique: number; segment: string } | null>(null);

  const sel = selected ? critiques[selected.critique] : null;
  const seg = sel?.segments.find((g) => g.id === selected?.segment) ?? null;

  function select(critique: number, g: Segment) {
    setSelected({ critique, segment: g.id });
    player.current?.seek(g.inMs);
    player.current?.play();
  }

  function playBoth() {
    if (!seg) return;
    player.current?.seek(seg.inMs);
    player.current?.play();
    if (demo.current) {
      demo.current.currentTime = 0;
      void demo.current.play();
    }
  }

  const delivered = critiques.filter((c) => c.delivered).length;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1">
          <p className="text-xs font-medium text-zinc-500">Your performance</p>
          <VideoPlayer ref={player} src={videoUrl} loop={seg && !isPoint(seg) ? seg : null} />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium text-zinc-500">
            {seg ? `${sel!.teacherName} · ${formatRange(seg)}` : "Select a passage below"}
          </p>
          {seg ? (
            <div className="space-y-2 rounded-lg border border-zinc-200 bg-white p-3">
              {seg.demoUrl ? (
                <video ref={demo} key={seg.demoUrl} src={seg.demoUrl} controls playsInline className="aspect-video w-full rounded bg-black" />
              ) : (
                <p className="text-sm text-zinc-500">No demo clip for this passage.</p>
              )}
              <p className="text-xs text-zinc-500">{seg.tag ? focusLabel(seg.tag) : ""}</p>
              <p className="whitespace-pre-wrap text-sm">{seg.comment}</p>
              {seg.demoUrl && (
                <button type="button" onClick={playBoth} className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100">
                  ▶ Play mine and the demo together
                </button>
              )}
            </div>
          ) : (
            <div className="grid aspect-video place-items-center rounded-lg border border-dashed border-zinc-300 text-sm text-zinc-500">
              {delivered ? "Pick a passage from a critique to compare." : "No critique delivered yet."}
            </div>
          )}
        </div>
      </div>

      <div className={`grid gap-4 ${critiques.length > 1 ? "lg:grid-cols-3 md:grid-cols-2" : ""}`}>
        {critiques.map((c, i) => (
          <CritiqueCard key={c.requestId} c={c} context={{ tokens, instrumentId }} selectedId={selected?.critique === i ? selected.segment : null} onSelect={(g) => select(i, g)} />
        ))}
      </div>
    </div>
  );
}

function CritiqueCard({
  c,
  context,
  selectedId,
  onSelect,
}: {
  c: ReviewCritique;
  context: ChoiceContext;
  selectedId: string | null;
  onSelect: (g: Segment) => void;
}) {
  const priorities = c.segments.filter((g) => c.topPriorityIds.includes(g.id));
  return (
    <section className={`space-y-3 rounded-lg border bg-white p-4 ${c.status === "cancelled" ? "border-zinc-100 opacity-60" : "border-zinc-200"}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">
          {c.teacherId ? (
            <Link href={`/teachers/${c.teacherId}`} className="hover:underline">
              {c.teacherName}
            </Link>
          ) : (
            c.teacherName
          )}
        </h2>
        <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs">{STATUS_LABELS[c.status] ?? c.status}</span>
      </div>

      {!c.delivered ? (
        <>
          <p className="text-sm text-zinc-600">
            {c.status === "cancelled"
              ? "You withdrew this request."
              : c.dueAt
                ? `Critique due ${formatKst(c.dueAt)}.`
                : "The VirtuosoConnect team will assign a teacher."}
          </p>
          {(c.status === "unassigned" || c.status === "assigned") && (
            <form action={withdrawRequest}>
              <input type="hidden" name="request_id" value={c.requestId} />
              <button className="text-xs text-zinc-600 underline hover:text-red-700">Withdraw this request</button>
            </form>
          )}
        </>
      ) : (
        <>
          <p className="whitespace-pre-wrap text-sm">{c.summary}</p>
          {c.studioSeconds !== null && c.studioSeconds > 0 && (
            <p className="text-xs text-zinc-500">Your teacher spent {minutesText(c.studioSeconds)} on this critique.</p>
          )}
          {priorities.length > 0 && (
            <div className="rounded-md bg-amber-50 p-2 text-sm">
              <p className="font-medium">★ Top priorities</p>
              <ol className="list-decimal pl-5">
                {priorities.map((g) => (
                  <li key={g.id}>
                    <button type="button" className="text-left hover:underline" onClick={() => onSelect(g)}>
                      {formatRange(g)} · {g.comment.split("\n")[0]}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <ul className="divide-y divide-zinc-100">
            {c.segments.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  onClick={() => onSelect(g)}
                  className={`flex w-full items-start gap-2 px-1 py-2 text-left text-sm ${g.id === selectedId ? "bg-zinc-100" : "hover:bg-zinc-50"}`}
                >
                  <span className="mt-1 h-3 w-3 shrink-0 rounded-sm" style={{ background: g.tag ? TAG_COLORS[g.tag] : UNTAGGED_COLOR }} />
                  <span className="w-24 shrink-0 font-mono text-xs tabular-nums">{formatRange(g)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="text-xs text-zinc-500">
                      {g.tag ? focusLabel(g.tag) : ""}
                      {g.demoUrl && " · demo"}
                    </span>
                    <span className="block truncate">{g.comment.split("\n")[0]}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Rating c={c} />
          <TeacherChoice c={c} context={context} />
          <ReportButton target="critique" id={c.requestId} label="Report this critique" />
        </>
      )}
    </section>
  );
}

function Rating({ c }: { c: ReviewCritique }) {
  const [rating, setRating] = useState(c.rating);
  const [pick, setPick] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  if (rating) {
    return (
      <p className="text-sm">
        Your rating: <span className="text-amber-500">{"★".repeat(rating)}</span>
        <span className="text-zinc-300">{"★".repeat(5 - rating)}</span>
        {c.ratingComment && <span className="text-zinc-600"> · “{c.ratingComment}”</span>}
      </p>
    );
  }
  return (
    <div className="space-y-2 rounded-md border border-zinc-200 p-2 text-sm">
      <p className="font-medium">How useful was this critique?</p>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onClick={() => setPick(n)}
            className={`text-xl ${n <= pick ? "text-amber-500" : "text-zinc-300"}`}
          >
            ★
          </button>
        ))}
      </div>
      <input
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={500}
        placeholder="Optional comment"
        className="w-full rounded border border-zinc-300 px-2 py-1"
      />
      <button
        type="button"
        disabled={!pick}
        onClick={async () => {
          const { error } = await rateCritique(c.requestId, pick, comment);
          if (error) setError(error);
          else setRating(pick);
        }}
        className="rounded bg-zinc-900 px-3 py-1 text-white disabled:opacity-40"
      >
        Send rating
      </button>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

const tokenWord = tokenText;

// After trying a teacher, the student says whether to keep learning with them.
// Keeping them costs KEEP_LEARNING_CRITIQUES times their price for this
// recording's length; trying someone else is a new critique at their price.
function TeacherChoice({ c, context }: { c: ReviewCritique; context: ChoiceContext }) {
  const [choice, setChoice] = useState<"keep" | "switch" | null>(c.matched ? "keep" : c.choice);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!c.teacherId) return null;
  const otherTeachers = `/teachers?instrument=${context.instrumentId}`;

  if (choice === "keep") {
    return (
      <p className="rounded-md bg-emerald-50 p-2 text-sm text-emerald-800">
        You&apos;re learning with {c.teacherName}. They can now see your name and email to get in touch.{" "}
        <Link href={`/critiques/new?instructor=${c.teacherId}&instrument=${context.instrumentId}`} className="underline">
          Send them your next recording
        </Link>
      </p>
    );
  }
  if (choice === "switch") {
    return (
      <p className="rounded-md bg-zinc-100 p-2 text-sm text-zinc-700">
        You chose to try someone else. A critique from another teacher uses tokens at their price.{" "}
        <Link href={otherTeachers} className="underline">
          See other musicians
        </Link>
      </p>
    );
  }

  const keep = c.keepTokens;
  const canKeep = keep !== null && context.tokens >= keep;
  return (
    <div className="space-y-2 rounded-md border border-zinc-200 p-3 text-sm">
      <p className="font-medium">Do you want to keep learning with {c.teacherName}?</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || !canKeep}
          onClick={async () => {
            if (
              !confirm(
                `Keep learning with ${c.teacherName}? This uses ${tokenWord(keep ?? 0)} (${KEEP_LEARNING_CRITIQUES} critiques at their price), and we'll share your name and email with them.`,
              )
            )
              return;
            setBusy(true);
            const { error } = await continueWithTeacher(c.requestId);
            setBusy(false);
            if (error) setError(error);
            else setChoice("keep");
          }}
          className="rounded-md bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-700 disabled:opacity-40"
        >
          Yes, keep this teacher ({keep === null ? "prices not set" : tokenWord(keep)})
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (!confirm(`Not ${c.teacherName}? You can try another teacher; their critique uses tokens at their price.`)) return;
            setBusy(true);
            const { error } = await declineTeacher(c.requestId);
            setBusy(false);
            if (error) setError(error);
            else setChoice("switch");
          }}
          className="rounded-md border border-zinc-300 px-3 py-1.5 font-medium hover:bg-zinc-100"
        >
          Not for me, try someone else
        </button>
      </div>
      <p className="text-xs text-zinc-500">
        You have {tokenWord(context.tokens)}.
        {!canKeep && " You need more tokens to keep this teacher; ask the VirtuosoConnect team."}
      </p>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
