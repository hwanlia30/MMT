import { SITE_URL, emailUser } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyDueSoon, notifyMissed } from "@/lib/notify";

// Scheduled work, run by /api/cron (hourly when hosted) or the admin page's
// "Run scheduled jobs now" button. Each job is safe to run again: it marks
// what it has done.

// Remind teachers a month before their badge expires.
async function badgeReminders() {
  const admin = createAdminClient()!;
  const { data } = await admin
    .from("verification_requests")
    .select("id, instructor_id, expires_at")
    .eq("status", "approved")
    .is("reminder_sent_at", null)
    .gt("expires_at", new Date().toISOString())
    .lte("expires_at", new Date(Date.now() + 30 * 86_400_000).toISOString());
  let sent = 0;
  for (const r of data ?? []) {
    const day = new Date(r.expires_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
    const dayEn = new Date(r.expires_at).toLocaleDateString("en-GB", { timeZone: "Asia/Seoul", dateStyle: "long" });
    const ok = await emailUser(r.instructor_id, {
      subject: "Your VirtuosoConnect verified badge expires soon / 인증 배지가 곧 만료됩니다",
      ko: `인증 배지가 ${day}에 만료됩니다. 프로필 페이지에서 최신 자료로 갱신을 요청하세요: ${SITE_URL}/account#verification`,
      en: `Your verified badge expires on ${dayEn}. Renew it with up-to-date proof on your Profile page: ${SITE_URL}/account#verification`,
    });
    if (ok) {
      await admin.from("verification_requests").update({ reminder_sent_at: new Date().toISOString() }).eq("id", r.id);
      sent++;
    }
  }
  return sent;
}

// Cancel requests past their deadline, refund them, and tell both people.
async function missedDeadlines() {
  const admin = createAdminClient()!;
  const { data, error } = await admin.rpc("process_missed_deadlines");
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { missed_request: string; refunded: number }[];
  for (const r of rows) await notifyMissed(r.missed_request, r.refunded);
  return rows.length;
}

// About a day before the deadline, remind the teacher and tell the student.
async function dueSoon() {
  const admin = createAdminClient()!;
  const { data } = await admin
    .from("critique_requests")
    .select("id")
    .in("status", ["assigned", "in_progress"])
    .is("due_soon_sent_at", null)
    .gt("due_at", new Date().toISOString())
    .lte("due_at", new Date(Date.now() + 24 * 3_600_000).toISOString());
  let sent = 0;
  for (const r of data ?? []) {
    if (await notifyDueSoon(r.id)) {
      await admin.from("critique_requests").update({ due_soon_sent_at: new Date().toISOString() }).eq("id", r.id);
      sent++;
    }
  }
  return sent;
}

export type JobResult =
  | { ok: false; error: string }
  | { ok: true; missedDeadlines: number; dueSoonEmails: number; badgeReminders: number };

export async function runJobs(): Promise<JobResult> {
  if (!createAdminClient()) return { ok: false, error: "SUPABASE_SECRET_KEY is not set, so scheduled jobs can't run." };
  try {
    return { ok: true, missedDeadlines: await missedDeadlines(), dueSoonEmails: await dueSoon(), badgeReminders: await badgeReminders() };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
