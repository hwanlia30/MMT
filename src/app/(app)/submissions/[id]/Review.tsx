"use client";

import { MachineText } from "@/components/MachineText";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import { useRef, useState } from "react";
import { ReportButton } from "@/components/ReportButton";
import { VideoPlayer, type VideoPlayerHandle } from "@/components/VideoPlayer";
import { STATUS_LABELS, focusLabel, formatKst } from "@/lib/critiques";
import { minutesText } from "@/lib/profile";
import { TAG_COLORS, UNTAGGED_COLOR, formatRange, isPoint, type Segment } from "@/lib/segments";
import { withdrawRequest } from "@/app/(app)/critiques/actions";
import { chooseHowToContinue, rateCritique } from "./actions";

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
  matchMode: "chat" | "outside" | null; // how the student continues with this teacher
  choice: "keep" | "switch" | "chat" | "outside" | null;
  acceptsOffsite: boolean; // the teacher takes students outside the app
  contact: { kind: string; value: string } | null; // only after choosing "outside"
  minorApproval: "pending" | "approved" | null; // under 18: the parent approves "outside"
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


// After a critique, the student chooses how to continue: on VirtuosoConnect
// (chat), outside the app (the teacher's contact, if they accept), or with
// another teacher. Keeping a teacher is free.
function TeacherChoice({ c, context }: { c: ReviewCritique; context: ChoiceContext }) {
  const t = useT();
  const initial = c.matchMode ?? (c.choice === "keep" ? "chat" : c.choice);
  const [choice, setChoice] = useState<"chat" | "outside" | "switch" | null>(initial);
  const [contact, setContact] = useState(c.contact);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!c.teacherId) return null;
  const otherTeachers = `/teachers?instrument=${context.instrumentId}`;

  async function choose(next: "chat" | "outside" | "switch") {
    setBusy(true);
    setError("");
    const { error, contact } = await chooseHowToContinue(c.requestId, next);
    setBusy(false);
    if (error) return setError(t(error));
    setContact(contact);
    setChoice(next);
  }

  if (choice === "chat") {
    return (
      <div className="space-y-1 rounded-md bg-emerald-50 p-3 text-sm text-emerald-900">
        <p>{t("You're continuing with {name} on VirtuosoConnect.", { name: c.teacherName })}</p>
        <p className="flex flex-wrap gap-x-4">
          <Link href={`/messages?with=${c.teacherId}`} className="font-medium underline">
            {t("Open the chat")}
          </Link>
          <Link href={`/critiques/new?instructor=${c.teacherId}&instrument=${context.instrumentId}`} className="underline">
            {t("Send them your next recording")}
          </Link>
        </p>
      </div>
    );
  }
  if (choice === "outside") {
    return (
      <div className="space-y-1 rounded-md bg-emerald-50 p-3 text-sm text-emerald-900">
        <p>{t("You're continuing with {name} outside the app.", { name: c.teacherName })}</p>
        {c.minorApproval === "pending" ? (
          <p>{t("Waiting for your parent or guardian to approve. If they do, the teacher's contact goes to them, not to you.")}</p>
        ) : c.minorApproval === "approved" ? (
          <p>{t("Your parent or guardian approved and has the teacher's contact.")}</p>
        ) : contact ? (
          <p className="font-medium">
            {contactLabel(contact.kind, t)}: <span className="select-all">{contact.value}</span>
          </p>
        ) : (
          <p>{t("Their contact isn't available right now. Please ask the VirtuosoConnect team.")}</p>
        )}
        <p className="text-xs text-emerald-800">{t("Payments and lessons outside the app aren't covered by VirtuosoConnect.")}</p>
        {c.acceptsOffsite && (
          <button type="button" disabled={busy} onClick={() => choose("chat")} className="text-xs underline">
            {t("Continue on VirtuosoConnect instead")}
          </button>
        )}
      </div>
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

  const option = "flex flex-col gap-1 rounded-md border p-3 text-left hover:border-zinc-900 disabled:opacity-50";
  return (
    <div className="space-y-3 rounded-md border border-zinc-200 p-3 text-sm">
      <p className="font-medium">{t("How would you like to continue with {name}?", { name: c.teacherName })}</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <button type="button" disabled={busy} onClick={() => choose("chat")} className={`${option} border-zinc-900 bg-zinc-50`}>
          <span className="font-semibold">{t("Continue on VirtuosoConnect")}</span>
          <span className="text-xs text-zinc-600">{t("Chat with them here and send recordings for paid critiques.")}</span>
        </button>
        <button
          type="button"
          disabled={busy || !c.acceptsOffsite}
          onClick={() => {
            const ask = c.minorApproval
              ? t("Continue with {name} outside the app? Because you're under 18, we'll ask your parent or guardian to approve.", { name: c.teacherName })
              : t("Continue with {name} outside the app? We'll show you their contact.", { name: c.teacherName });
            if (confirm(ask)) choose("outside");
          }}
          className={`${option} border-zinc-200`}
        >
          <span className="font-semibold">{t("Continue outside the app")}</span>
          <span className="text-xs text-zinc-600">
            {!c.acceptsOffsite
              ? t("This teacher only continues on VirtuosoConnect.")
              : c.minorApproval
                ? t("Needs your parent or guardian's approval; the contact goes to them.")
                : t("We share the teacher's contact with you.")}
          </span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (confirm(t("Not {name}? You can try another teacher; their critique uses tokens at their price.", { name: c.teacherName }))) choose("switch");
          }}
          className={`${option} border-zinc-200`}
        >
          <span className="font-semibold">{t("Try another teacher")}</span>
          <span className="text-xs text-zinc-600">{t("A new critique from someone else, at their price.")}</span>
        </button>
      </div>
      <div className="rounded-md bg-amber-50 p-3 text-xs text-amber-950">
        <p className="font-semibold">{t("Why stay on VirtuosoConnect?")}</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          <li>{t("Payment protection and refunds if a teacher misses a deadline")}</li>
          <li>{t("All your videos and feedback in one place")}</li>
          <li>{t("A history of your progress over time")}</li>
        </ul>
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

function contactLabel(kind: string, t: ReturnType<typeof useT>) {
  return kind === "kakao" ? t("KakaoTalk ID") : kind === "phone" ? t("Phone") : t("Email");
}
