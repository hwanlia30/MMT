import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import type { Conversation } from "@/lib/chat";
import { formatKst } from "@/lib/critiques";
import { getT } from "@/lib/i18n/server";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { Chat } from "./Chat";

export default async function MessagesPage({ searchParams }: PageProps<"/messages">) {
  const t = await getT();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("Messages")}</h1>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading…")}</p>}>
          <Messages searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Messages({ searchParams }: Pick<PageProps<"/messages">, "searchParams">) {
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");
  const t = await getT();
  const params = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc("list_conversations");
  const conversations = (data ?? []) as Conversation[];
  const otherOf = (c: Conversation) =>
    c.student_id === profile.id
      ? { id: c.instructor_id, name: c.instructor_name ?? t("Teacher") }
      : c.instructor_id === profile.id
        ? { id: c.student_id, name: c.student_name ?? t("Student") }
        : { id: c.instructor_id, name: `${c.student_name ?? t("Student")} · ${c.instructor_name ?? t("Teacher")}` };

  // ?with=<person> (from a critique) or ?c=<conversation>.
  const withId = typeof params.with === "string" ? params.with : null;
  const convId = typeof params.c === "string" ? params.c : null;
  const open =
    conversations.find((c) => c.id === convId) ??
    conversations.find((c) => withId && otherOf(c).id === withId) ??
    (conversations.length > 0 && !withId ? conversations[0] : null);

  if (conversations.length === 0) {
    return (
      <p className="rounded-lg border border-zinc-200 bg-white p-6 text-sm text-zinc-600">
        {profile.role === "parent"
          ? t("No chats yet. Your child's chats with their teachers appear here once your accounts are linked.")
          : profile.role === "instructor"
          ? t("No chats yet. When a student chooses to continue with you after a critique, your chat appears here.")
          : t("No chats yet. After a critique, choose \"Continue on VirtuosoConnect\" to chat with that teacher.")}
      </p>
    );
  }

  const { data: blocks } = await supabase.from("user_blocks").select("blocker_id, blocked_id");
  const iBlocked = new Set((blocks ?? []).filter((b) => b.blocker_id === profile.id).map((b) => b.blocked_id as string));

  return (
    <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
      <ul className="divide-y divide-zinc-200 self-start rounded-lg border border-zinc-200 bg-white">
        {conversations.map((c) => {
          const other = otherOf(c);
          const active = open?.id === c.id;
          return (
            <li key={c.id}>
              <Link href={`/messages?c=${c.id}`} className={`flex flex-col gap-0.5 p-3 text-sm ${active ? "bg-zinc-100" : "hover:bg-zinc-50"}`}>
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{other.name}</span>
                  {c.unread > 0 && (
                    <span className="rounded-full bg-wine px-1.5 text-xs font-semibold text-white">{c.unread}</span>
                  )}
                </span>
                <span className="truncate text-xs text-zinc-500">
                  {c.last_kind ? preview(c.last_kind, c.last_body, t) : t("No messages yet")}
                </span>
                {c.last_message_at && <span className="text-xs text-zinc-400">{formatKst(c.last_message_at, t.locale)}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      {open ? (
        <Chat
          key={open.id}
          conversationId={open.id}
          me={profile.id}
          role={profile.role}
          other={otherOf(open)}
          studentId={open.student_id}
          instructorId={open.instructor_id}
          participant={profile.id === open.student_id || profile.id === open.instructor_id}
          blocked={open.blocked}
          iBlocked={iBlocked.has(otherOf(open).id)}
        />
      ) : (
        <p className="text-sm text-zinc-600">{t("Choose a chat.")}</p>
      )}
    </div>
  );
}

function preview(kind: string, body: string | null, t: Awaited<ReturnType<typeof getT>>) {
  if (kind === "text") return body ?? "";
  if (kind === "video") return t("Video");
  if (kind === "audio") return t("Voice clip");
  if (kind === "image") return t("Photo");
  if (kind === "critique_offer") return t("Suggested a paid critique");
  return t("Critique request");
}
