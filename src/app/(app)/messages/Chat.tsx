"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ReportButton } from "@/components/ReportButton";
import {
  CHAT_BUCKET,
  CHAT_MAX_AUDIO_BYTES,
  CHAT_MAX_IMAGE_BYTES,
  CHAT_MAX_TEXT,
  CHAT_MAX_VIDEO_BYTES,
  CHAT_MAX_VIDEO_SECONDS,
  CHAT_MAX_VOICE_SECONDS,
  extensionFor,
  kindForFile,
  type ChatMessage,
} from "@/lib/chat";
import { formatDuration, formatKst } from "@/lib/critiques";
import { useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { readVideoDuration, resumableUpload } from "@/lib/upload";
import { markRead, setBlocked } from "./actions";

const POLL_MS = 5000;
const COLUMNS = "id, sender_id, kind, body, file_path, duration_seconds, request_id, created_at";

export function Chat({
  conversationId,
  me,
  role,
  other,
  studentId,
  instructorId,
  participant,
  blocked,
  iBlocked,
}: {
  conversationId: string;
  me: string;
  role: string;
  other: { id: string; name: string };
  studentId: string;
  instructorId: string;
  participant: boolean; // false for a parent reading their child's chat
  blocked: boolean;
  iBlocked: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [recording, setRecording] = useState<{ stop: () => void; started: number } | null>(null);
  const [now, setNow] = useState(0);
  const lastId = useRef(0);
  const bottom = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Loads messages newer than the last one seen, with links to their files.
  const load = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("messages")
      .select(COLUMNS)
      .eq("conversation_id", conversationId)
      .gt("id", lastId.current)
      .order("id")
      .limit(200)
      .returns<ChatMessage[]>();
    setLoaded(true);
    if (!data?.length) return;
    lastId.current = data[data.length - 1].id;
    const paths = data.map((m) => m.file_path).filter((p): p is string => !!p);
    if (paths.length) {
      const { data: signed } = await supabase.storage.from(CHAT_BUCKET).createSignedUrls(paths, 3600);
      const fresh: Record<string, string> = {};
      for (const s of signed ?? []) if (s.path && s.signedUrl) fresh[s.path] = s.signedUrl;
      setUrls((u) => ({ ...u, ...fresh }));
    }
    setMessages((m) => [...m, ...data]);
    if (participant && data.some((m) => m.sender_id !== me)) {
      await markRead(conversationId);
      router.refresh(); // updates the unread badge in the header
    }
  }, [conversationId, me, participant, router]);

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      if (!stopped && document.visibilityState === "visible") await load();
    };
    void tick();
    const timer = setInterval(tick, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [load]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  // Recording timer.
  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [recording]);

  async function send(row: Partial<ChatMessage>) {
    const supabase = createClient();
    const { error } = await supabase.from("messages").insert({ conversation_id: conversationId, sender_id: me, ...row });
    if (error) {
      setError(t("Could not send the message. Please try again."));
      return false;
    }
    await load();
    return true;
  }

  async function sendText(event: React.FormEvent) {
    event.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setError("");
    if (await send({ kind: "text", body })) setText("");
    setBusy(false);
  }

  async function sendFile(file: File | Blob, kind: "video" | "audio" | "image", duration: number | null, ext: string) {
    setBusy(true);
    setError("");
    const path = `${conversationId}/${crypto.randomUUID()}.${ext}`;
    try {
      if (kind === "video") {
        setProgress(0);
        await resumableUpload(CHAT_BUCKET, path, file as File, setProgress).done;
      } else {
        const { error } = await createClient().storage.from(CHAT_BUCKET).upload(path, file, { contentType: file.type });
        if (error) throw error;
      }
      await send({ kind, file_path: path, duration_seconds: duration ? Math.round(duration * 100) / 100 : null });
    } catch {
      setError(t("The upload failed. Please try again."));
    } finally {
      setProgress(null);
      setBusy(false);
    }
  }

  async function pickFile(file: File | undefined) {
    if (fileInput.current) fileInput.current.value = "";
    if (!file) return;
    const kind = kindForFile(file);
    if (!kind) return setError(t("Send a video (MP4, MOV or WebM), a voice clip or a photo (JPG, PNG, WebP or HEIC)."));
    if (kind === "video") {
      if (file.size > CHAT_MAX_VIDEO_BYTES) return setError(t("Videos in chat can be at most 500 MB."));
      let duration: number;
      try {
        duration = await readVideoDuration(file);
      } catch {
        return setError(t("Could not read this video. Try MP4 or MOV."));
      }
      if (duration > CHAT_MAX_VIDEO_SECONDS) {
        return setError(t("The video is {time} long; the limit is 15 minutes.", { time: formatDuration(duration) }));
      }
      return sendFile(file, "video", duration, extensionFor(file, "mp4"));
    }
    if (kind === "audio" && file.size > CHAT_MAX_AUDIO_BYTES) return setError(t("Voice clips can be at most 50 MB."));
    if (kind === "image" && file.size > CHAT_MAX_IMAGE_BYTES) return setError(t("Photos can be at most 15 MB."));
    return sendFile(file, kind, null, extensionFor(file, kind === "audio" ? "m4a" : "jpg"));
  }

  async function startRecording() {
    setError("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setError(t("Allow the microphone to record a voice clip."));
    }
    const type = ["audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    const started = Date.now();
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      setRecording(null);
      const mime = (recorder.mimeType || "audio/webm").split(";")[0];
      const blob = new Blob(chunks, { type: mime });
      const seconds = (Date.now() - started) / 1000;
      if (blob.size > 0) void sendFile(blob, "audio", seconds, mime === "audio/mp4" ? "m4a" : mime === "audio/ogg" ? "ogg" : "webm");
    };
    recorder.start();
    const limit = setTimeout(() => recorder.state === "recording" && recorder.stop(), CHAT_MAX_VOICE_SECONDS * 1000);
    setNow(started);
    setRecording({
      started,
      stop: () => {
        clearTimeout(limit);
        if (recorder.state === "recording") recorder.stop();
      },
    });
  }

  const canSend = participant && !blocked;
  const nameOf = (id: string) => (id === me ? t("You") : id === other.id ? other.name : id === studentId ? t("Student") : t("Teacher"));

  return (
    <section className="flex min-h-[28rem] flex-col rounded-lg border border-zinc-200 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 p-3">
        <span className="font-semibold">{other.name}</span>
        {participant && (
          <span className="flex flex-wrap items-center gap-3 text-xs">
            {role === "student" && (
              <Link href={`/critiques/new?instructor=${instructorId}`} className="btn-press rounded-md bg-zinc-900 px-2.5 py-1 font-medium text-white hover:bg-zinc-700">
                {t("Request a paid critique")}
              </Link>
            )}
            {role === "student" && <ReportButton target="instructor" id={other.id} label="Report teacher" />}
            <button
              type="button"
              className="text-zinc-500 underline hover:text-red-700"
              onClick={async () => {
                if (!iBlocked && !confirm(t("Block {name}? Neither of you will be able to send messages in this chat.", { name: other.name }))) return;
                const { error } = await setBlocked(other.id, !iBlocked);
                if (error) setError(t(error));
                router.refresh();
              }}
            >
              {iBlocked ? t("Unblock") : t("Block")}
            </button>
          </span>
        )}
      </header>

      {role === "instructor" && (
        <p className="border-b border-zinc-100 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          {t("Keep lessons professional and keep messages on VirtuosoConnect where possible. Chats with students under 18 can be read by their parent or guardian.")}
        </p>
      )}

      <ol className="flex-1 space-y-3 overflow-y-auto p-3" style={{ maxHeight: "32rem" }}>
        {loaded && messages.length === 0 && <li className="text-sm text-zinc-500">{t("No messages yet. Say hello!")}</li>}
        {messages.map((m) => {
          const mine = m.sender_id === me;
          return (
            <li key={m.id} className={`flex flex-col gap-1 ${mine ? "items-end" : "items-start"}`}>
              <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${mine ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-900"}`}>
                <MessageBody m={m} url={m.file_path ? urls[m.file_path] : undefined} role={role} instructorId={instructorId} mine={mine} />
              </div>
              <span className="flex gap-2 text-[11px] text-zinc-400">
                {nameOf(m.sender_id)} · {formatKst(m.created_at, t.locale)}
                {!mine && participant && <ReportButton target="message" id={String(m.id)} label="Report" />}
              </span>
            </li>
          );
        })}
        <div ref={bottom} />
      </ol>

      <footer className="space-y-2 border-t border-zinc-200 p-3">
        {error && <p className="text-xs text-red-700">{error}</p>}
        {progress !== null && (
          <div className="h-1.5 rounded bg-zinc-200">
            <div className="h-1.5 rounded bg-zinc-900" style={{ width: `${progress * 100}%` }} />
          </div>
        )}
        {!participant ? (
          <p className="text-xs text-zinc-500">{t("You can read this chat as a parent or guardian. Only the student and teacher send messages.")}</p>
        ) : blocked ? (
          <p className="text-xs text-zinc-500">
            {iBlocked ? t("You blocked {name}. Unblock to send messages again.", { name: other.name }) : t("You can't send messages in this chat.")}
          </p>
        ) : (
          <form onSubmit={sendText} className="flex flex-wrap items-end gap-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void sendText(e);
                }
              }}
              maxLength={CHAT_MAX_TEXT}
              rows={2}
              placeholder={t("Write a message")}
              aria-label={t("Message")}
              className="min-w-0 flex-1 resize-none rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
            />
            <div className="flex flex-wrap gap-2 text-sm">
              <input
                ref={fileInput}
                type="file"
                accept="video/mp4,video/quicktime,video/webm,audio/*,image/jpeg,image/png,image/webp,image/heic"
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0])}
              />
              <button type="button" disabled={busy || !canSend} onClick={() => fileInput.current?.click()} className="rounded-md border border-zinc-300 px-3 py-2 hover:bg-zinc-100 disabled:opacity-50">
                {t("Video, photo or audio")}
              </button>
              {recording ? (
                <button type="button" onClick={recording.stop} className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-red-800">
                  {t("Stop ({time})", { time: formatDuration(Math.max(0, (now - recording.started) / 1000)) })}
                </button>
              ) : (
                <button type="button" disabled={busy} onClick={startRecording} className="rounded-md border border-zinc-300 px-3 py-2 hover:bg-zinc-100 disabled:opacity-50">
                  {t("Record voice")}
                </button>
              )}
              {role === "instructor" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => send({ kind: "critique_offer", body: text.trim() || null }).then((ok) => ok && setText(""))}
                  className="rounded-md border border-zinc-300 px-3 py-2 hover:bg-zinc-100 disabled:opacity-50"
                >
                  {t("Suggest a paid critique")}
                </button>
              )}
              <button disabled={busy || !text.trim()} className="btn-press rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700 disabled:opacity-50">
                {t("Send")}
              </button>
            </div>
          </form>
        )}
        <p className="text-[11px] text-zinc-400">
          {t("Videos up to 15 minutes and 500 MB. Voice clips up to 5 minutes. Photos up to 15 MB, e.g. sheet music.")}
        </p>
      </footer>
    </section>
  );
}

function MessageBody({ m, url, role, instructorId, mine }: { m: ChatMessage; url?: string; role: string; instructorId: string; mine: boolean }) {
  const t = useT();
  if (m.kind === "text") return <p className="whitespace-pre-wrap break-words">{m.body}</p>;
  if (m.kind === "video")
    return url ? (
      <video src={url} controls preload="metadata" className="max-h-80 w-full max-w-md rounded bg-black" />
    ) : (
      <span>{t("Video")}</span>
    );
  if (m.kind === "audio") return url ? <audio src={url} controls className="max-w-xs" /> : <span>{t("Voice clip")}</span>;
  if (m.kind === "image")
    return url ? (
      <a href={url} target="_blank" rel="noreferrer">
        {/* Signed, private storage links: next/image can't optimise them. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={t("Photo")} className="max-h-80 max-w-full rounded" />
      </a>
    ) : (
      <span>{t("Photo")}</span>
    );
  if (m.kind === "critique_offer")
    return (
      <div className="space-y-1">
        <p className="font-medium">{t("Suggested a paid critique")}</p>
        {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
        {role === "student" && !mine && (
          <Link href={`/critiques/new?instructor=${instructorId}`} className="inline-block rounded bg-white px-2 py-1 text-xs font-medium text-zinc-900 underline">
            {t("Send a recording for a critique")}
          </Link>
        )}
      </div>
    );
  return (
    <div className="space-y-1">
      <p className="font-medium">{t("Sent a recording for a paid critique")}</p>
      <Link href="/critiques" className={`text-xs underline ${mine ? "text-white" : ""}`}>
        {role === "instructor" ? t("See requests") : t("See my critiques")}
      </Link>
    </div>
  );
}
