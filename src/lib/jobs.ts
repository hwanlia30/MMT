import { SITE_URL, emailUser } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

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

export type JobResult = { ok: false; error: string } | { ok: true; badgeReminders: number };

export async function runJobs(): Promise<JobResult> {
  if (!createAdminClient()) return { ok: false, error: "SUPABASE_SECRET_KEY is not set, so scheduled jobs can't run." };
  return { ok: true, badgeReminders: await badgeReminders() };
}
