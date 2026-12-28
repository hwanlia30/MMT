// Limits for files sent in the in-app chat. The storage bucket also caps
// every file at 500 MB and checks the file types.
export const CHAT_BUCKET = "chat";
export const CHAT_MAX_VIDEO_SECONDS = 15 * 60;
export const CHAT_MAX_VIDEO_BYTES = 500 * 1024 ** 2;
export const CHAT_MAX_AUDIO_BYTES = 50 * 1024 ** 2;
export const CHAT_MAX_IMAGE_BYTES = 15 * 1024 ** 2;
export const CHAT_MAX_VOICE_SECONDS = 5 * 60;
export const CHAT_MAX_TEXT = 4000;

export type ChatKind = "text" | "video" | "audio" | "image" | "critique_offer" | "critique";

export type ChatMessage = {
  id: number;
  sender_id: string;
  kind: ChatKind;
  body: string | null;
  file_path: string | null;
  duration_seconds: number | null;
  request_id: string | null;
  created_at: string;
};

export type Conversation = {
  id: string;
  student_id: string;
  student_name: string | null;
  instructor_id: string;
  instructor_name: string | null;
  last_message_at: string | null;
  last_kind: ChatKind | null;
  last_body: string | null;
  unread: number;
  blocked: boolean;
};

/** Which kind of message a picked file becomes, or null if it isn't allowed. */
export function kindForFile(file: File): "video" | "audio" | "image" | null {
  if (["video/mp4", "video/quicktime", "video/webm"].includes(file.type)) return "video";
  if (file.type.startsWith("audio/")) return "audio";
  if (["image/jpeg", "image/png", "image/webp", "image/heic"].includes(file.type)) return "image";
  return null;
}

export function extensionFor(file: File | Blob, fallback: string) {
  const fromName = file instanceof File ? file.name.split(".").pop()?.toLowerCase() : undefined;
  return fromName && /^[a-z0-9]{1,5}$/.test(fromName) ? fromName : fallback;
}
