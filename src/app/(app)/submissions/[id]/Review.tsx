"use client";

import { MachineText } from "@/components/MachineText";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";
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
  missed: boolean; // cancelled because the teacher missed the deadline (refunded)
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
/** DeepL translations of the teachers' text, from original to translated. */
type Translations = Record<string, string>;

export function Review({
  videoUrl,
  critiques,
  tokens,
  instrumentId,
  translations = {},
}: {
  videoUrl: string;
  critiques: ReviewCritique[];
  translations?: Translations;
} & ChoiceContext) {
  const t = useT();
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
          <p className="text-xs font-medium text-zinc-500">{t("Your performance")}</p>
          <VideoPlayer ref={player} src={videoUrl} loop={seg && !isPoint(seg) ? seg : null} />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium text-zinc-500">
            {seg ? `${sel!.teacherName} · ${formatRange(seg)}` : t("Select a passage below")}
          </p>
          {seg ? (
            <div className="space-y-2 rounded-lg border border-zinc-200 bg-white p-3">
              {seg.demoUrl ? (
                <video ref={demo} key={seg.demoUrl} src={seg.demoUrl} controls playsInline className="aspect-video w-full rounded bg-black" />
              ) : (
                <p className="text-sm text-zinc-500">{t("No demo clip for this passage.")}</p>
              )}
              <p className="text-xs text-zinc-500">{seg.tag ? focusLabel(seg.tag, t) : ""}</p>
              <MachineText key={seg.id} text={seg.comment} translated={translations[seg.comment]} className="whitespace-pre-wrap text-sm" />
              {seg.demoUrl && (
                <button type="button" onClick={playBoth} className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100">
                  ▶ {t("Play mine and the demo together")}
                </button>
              )}
            </div>
          ) : (
            <div className="grid aspect-video place-items-center rounded-lg border border-dashed border-zinc-300 text-sm text-zinc-500">
              {delivered ? t("Pick a passage from a critique to compare.") : t("No critique delivered yet.")}
            </div>
          )}
        </div>
      </div>

      <div className={`grid gap-4 ${critiques.length > 1 ? "lg:grid-cols-3 md:grid-cols-2" : ""}`}>
        {critiques.map((c, i) => (
          <CritiqueCard key={c.requestId} c={c} translations={translations} context={{ tokens, instrumentId }} selectedId={selected?.critique === i ? selected.segment : null} onSelect={(g) => select(i, g)} />
        ))}
      </div>
    </div>
  );
}

function CritiqueCard({
  c,
  translations,
  context,
  selectedId,
  onSelect,
}: {
  c: ReviewCritique;
  translations: Translations;
  context: ChoiceContext;
  selectedId: string | null;
  onSelect: (g: Segment) => void;
}) {
  const t = useT();
  const firstLine = (s: string) => (translations[s] ?? s).split("\n")[0];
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
        <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs">{c.missed ? t("Missed deadline") : t(STATUS_LABELS[c.status] ?? c.status)}</span>
      </div>

      {!c.delivered ? (
        <>
          <p className="text-sm text-zinc-600">
            {c.missed
              ? t("The teacher missed the deadline, so your tokens were returned.")
              : c.status === "cancelled"
                ? t("You withdrew this request.")
                : c.dueAt
                  ? t("Critique due {date}.", { date: formatKst(c.dueAt, t.locale) })
                  : t("The VirtuosoConnect team will assign a teacher.")}
          </p>
          {(c.status === "unassigned" || c.status === "assigned") && (
            <form action={withdrawRequest}>
              <input type="hidden" name="request_id" value={c.requestId} />
              <button className="text-xs text-zinc-600 underline hover:text-red-700">{t("Withdraw this request")}</button>
            </form>
          )}
        </>
      ) : (
        <>
          <MachineText text={c.summary} translated={translations[c.summary]} className="whitespace-pre-wrap text-sm" />
          {c.studioSeconds !== null && c.studioSeconds > 0 && (
            <p className="text-xs text-zinc-500">{t("Your teacher spent {time} on this critique.", { time: minutesText(c.studioSeconds, t) })}</p>
          )}
          {priorities.length > 0 && (
            <div className="rounded-md bg-amber-50 p-2 text-sm">
              <p className="font-medium">★ {t("Top priorities")}</p>
              <ol className="list-decimal pl-5">
                {priorities.map((g) => (
                  <li key={g.id}>
                    <button type="button" className="text-left hover:underline" onClick={() => onSelect(g)}>
                      {formatRange(g)} · {firstLine(g.comment)}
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
                      {g.tag ? focusLabel(g.tag, t) : ""}
                      {g.demoUrl && ` · ${t("demo")}`}
                    </span>
                    <span className="block truncate">{firstLine(g.comment)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Rating c={c} />
          <TeacherChoice c={c} context={context} />
          <ReportButton target="critique" id={c.requestId} label={t("Report this critique")} />
        </>
      )}
    </section>
  );
}

function Rating({ c }: { c: ReviewCritique }) {
  const t = useT();
  const [rating, setRating] = useState(c.rating);
  const [pick, setPick] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  if (rating) {
    return (
      <p className="text-sm">
        {t("Your rating:")} <span className="text-amber-500">{"★".repeat(rating)}</span>
        <span className="text-zinc-300">{"★".repeat(5 - rating)}</span>
        {c.ratingComment && <span className="text-zinc-600"> · “{c.ratingComment}”</span>}
      </p>
    );
  }
  return (
    <div className="space-y-2 rounded-md border border-zinc-200 p-2 text-sm">
      <p className="font-medium">{t("How useful was this critique?")}</p>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={t(n > 1 ? "{n} stars" : "{n} star", { n })}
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
        placeholder={t("Optional comment")}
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
        {t("Send rating")}
      </button>
      {error && <p className="text-xs text-red-700">{t(error)}</p>}
    </div>
  );
}


// After trying a teacher, the student says whether to keep learning with them.
// Keeping them costs KEEP_LEARNING_CRITIQUES times their price for this
// recording's length; trying someone else is a new critique at their price.
function TeacherChoice({ c, context }: { c: ReviewCritique; context: ChoiceContext }) {
  const t = useT();
  const [choice, setChoice] = useState<"keep" | "switch" | null>(c.matched ? "keep" : c.choice);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!c.teacherId) return null;
  const otherTeachers = `/teachers?instrument=${context.instrumentId}`;

  if (choice === "keep") {
    return (
      <p className="rounded-md bg-emerald-50 p-2 text-sm text-emerald-800">
        {t("You're learning with {name}. They can now see your name and email to get in touch.", { name: c.teacherName })}{" "}
        <Link href={`/critiques/new?instructor=${c.teacherId}&instrument=${context.instrumentId}`} className="underline">
          {t("Send them your next recording")}
        </Link>
      </p>
    );
  }
  if (choice === "switch") {
    return (
      <p className="rounded-md bg-zinc-100 p-2 text-sm text-zinc-700">
        {t("You chose to try someone else. A critique from another teacher uses tokens at their price.")}{" "}
        <Link href={otherTeachers} className="underline">
          {t("See other musicians")}
        </Link>
      </p>
    );
  }

  const keep = c.keepTokens;
  const canKeep = keep !== null && context.tokens >= keep;
  return (
    <div className="space-y-2 rounded-md border border-zinc-200 p-3 text-sm">
      <p className="font-medium">{t("Do you want to keep learning with {name}?", { name: c.teacherName })}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || !canKeep}
          onClick={async () => {
            if (
              !confirm(
                t("Keep learning with {name}? This uses {tokens} ({n} critiques at their price), and we'll share your name and email with them.", {
                  name: c.teacherName,
                  tokens: tokenText(keep ?? 0, t),
                  n: KEEP_LEARNING_CRITIQUES,
                }),
              )
            )
              return;
            setBusy(true);
            const { error } = await continueWithTeacher(c.requestId);
            setBusy(false);
            if (error) setError(t(error));
            else setChoice("keep");
          }}
          className="rounded-md bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-700 disabled:opacity-40"
        >
          {t("Yes, keep this teacher ({tokens})", { tokens: keep === null ? t("prices not set") : tokenText(keep, t) })}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (!confirm(t("Not {name}? You can try another teacher; their critique uses tokens at their price.", { name: c.teacherName }))) return;
            setBusy(true);
            const { error } = await declineTeacher(c.requestId);
            setBusy(false);
            if (error) setError(t(error));
            else setChoice("switch");
          }}
          className="rounded-md border border-zinc-300 px-3 py-1.5 font-medium hover:bg-zinc-100"
        >
          {t("Not for me, try someone else")}
        </button>
      </div>
      <p className="text-xs text-zinc-500">
        {t("You have {tokens}.", { tokens: tokenText(context.tokens, t) })}
        {!canKeep && ` ${t("You need more tokens to keep this teacher; ask the VirtuosoConnect team.")}`}
      </p>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
