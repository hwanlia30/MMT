import { SITE_URL, emailAddress, emailUser } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

// The emails people get. Each has Korean first, then English (see email.ts).
// Callers send these with after(), so a slow mail server never slows a page.

const day = (iso: string) => ({
  ko: new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "long", timeStyle: "short" }),
  en: new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Seoul", dateStyle: "long", timeStyle: "short" }) + " (Korean time)",
});

async function requestInfo(requestId: string) {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data } = await admin
    .from("critique_requests")
    .select("id, instructor_id, due_at, student_code, submissions!inner(id, student_id, piece_text, pieces(title))")
    .eq("id", requestId)
    .maybeSingle<{
      id: string;
      instructor_id: string;
      due_at: string | null;
      student_code: string;
      submissions: { id: string; student_id: string; piece_text: string | null; pieces: { title: string } | null };
    }>();
  if (!data) return null;
  const piece = data.submissions.pieces?.title ?? data.submissions.piece_text ?? "";
  return { ...data, piece, studentId: data.submissions.student_id, submissionId: data.submissions.id };
}

// To the teacher, when a student sends them a recording.
export async function notifyNewRequest(requestId: string) {
  const r = await requestInfo(requestId);
  if (!r?.due_at) return;
  const due = day(r.due_at);
  await emailUser(r.instructor_id, {
    subject: `New critique request / 새 피드백 요청: ${r.piece}`,
    ko: `새 피드백 요청이 왔습니다 (${r.piece}). 마감: ${due.ko}.\n${SITE_URL}/critiques`,
    en: `You have a new critique request (${r.piece}). Due by ${due.en}.\n${SITE_URL}/critiques`,
  });
}

// To the student, when their critique is ready.
export async function notifyDelivered(requestId: string) {
  const r = await requestInfo(requestId);
  if (!r) return;
  await emailUser(r.studentId, {
    subject: `Your critique is ready / 피드백이 도착했습니다: ${r.piece}`,
    ko: `${r.piece}에 대한 선생님의 피드백이 도착했습니다.\n${SITE_URL}/submissions/${r.submissionId}`,
    en: `Your teacher's critique of ${r.piece} is ready.\n${SITE_URL}/submissions/${r.submissionId}`,
  });
}

export async function notifyNewSubmission(submissionId: string) {
  const { data } = (await createAdminClient()?.from("critique_requests").select("id").eq("submission_id", submissionId)) ?? {};
  for (const r of data ?? []) await notifyNewRequest(r.id);
}

// To both, about a day before the deadline.
export async function notifyDueSoon(requestId: string) {
  const r = await requestInfo(requestId);
  if (!r?.due_at) return false;
  const due = day(r.due_at);
  const a = await emailUser(r.instructor_id, {
    subject: `Critique due soon / 피드백 마감 임박: ${r.piece}`,
    ko: `학생 ${r.student_code}의 피드백 마감이 ${due.ko}입니다. 마감을 넘기면 요청이 취소되고 학생에게 토큰이 환불됩니다.\n${SITE_URL}/critiques`,
    en: `The critique for student ${r.student_code} is due by ${due.en}. If the deadline passes, the request is cancelled and the student's tokens are returned.\n${SITE_URL}/critiques`,
  });
  const b = await emailUser(r.studentId, {
    subject: `Your critique is due soon / 피드백 마감 안내: ${r.piece}`,
    ko: `${r.piece} 피드백은 ${due.ko}까지 도착할 예정입니다. 그때까지 오지 않으면 토큰이 자동으로 환불되고 다른 선생님께 보낼 수 있습니다.\n${SITE_URL}/submissions/${r.submissionId}`,
    en: `Your critique of ${r.piece} is due by ${due.en}. If it hasn't arrived by then, your tokens come back automatically and you can send the recording to another teacher.\n${SITE_URL}/submissions/${r.submissionId}`,
  });
  return a || b;
}

// To both, after a missed deadline (the tokens are already back).
export async function notifyMissed(requestId: string, tokens: number) {
  const r = await requestInfo(requestId);
  if (!r) return;
  await emailUser(r.studentId, {
    subject: `Your tokens are back / 토큰이 환불되었습니다: ${r.piece}`,
    ko: `죄송합니다. 선생님이 마감까지 ${r.piece} 피드백을 보내지 못해 ${tokens} 토큰을 돌려드렸습니다. 같은 녹음을 다른 선생님께 보낼 수 있습니다:\n${SITE_URL}/submissions/${r.submissionId}`,
    en: `Sorry: your teacher didn't send the critique of ${r.piece} by the deadline, so your ${tokens} tokens are back. You can send the same recording to another teacher:\n${SITE_URL}/submissions/${r.submissionId}`,
  });
  await emailUser(r.instructor_id, {
    subject: `Missed deadline / 마감을 넘긴 요청: ${r.piece}`,
    ko: `학생 ${r.student_code}의 피드백이 마감을 넘겨 요청이 취소되었고 학생에게 환불되었습니다.`,
    en: `The critique for student ${r.student_code} passed its deadline, so the request was cancelled and the student was refunded.`,
  });
}

// To the parent or guardian a student under 18 named at sign-up.
export async function inviteGuardian(guardianEmail: string, studentName: string) {
  const link = `${SITE_URL}/signup/parent?email=${encodeURIComponent(guardianEmail)}`;
  const name = studentName || "Your child";
  await emailAddress(guardianEmail, {
    subject: "VirtuosoConnect: please create a parent account / 보호자 계정을 만들어 주세요",
    ko: `${studentName || "자녀"} 학생이 VirtuosoConnect에 가입하면서 보호자로 이 이메일을 적었습니다.\n만 18세 미만 학생은 보호자 계정이 연결되어야 합니다. 보호자는 자녀의 채팅을 읽을 수 있고, 앱 밖에서 선생님과 연락하려면 보호자의 승인이 필요합니다.\n\n이 이메일로 보호자 계정을 만들어 주세요:\n${link}`,
    en: `${name} signed up for VirtuosoConnect and gave this email for their parent or guardian.\nStudents under 18 need a linked parent account. You can read their chats, and they need your approval to contact a teacher outside the app.\n\nCreate a parent account with this email:\n${link}`,
  });
}

// To a linked parent, when their child asks to continue with a teacher
// outside the app.
export async function notifyParentOffsite(studentId: string, teacherName: string) {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: link } = await admin.from("guardian_links").select("parent_id, guardian_email").eq("student_id", studentId).maybeSingle();
  const { data: child } = await admin.from("profiles").select("display_name").eq("id", studentId).maybeSingle();
  if (!link) return;
  if (!link.parent_id) return inviteGuardian(link.guardian_email, child?.display_name ?? "");
  await emailUser(link.parent_id, {
    subject: "VirtuosoConnect: your approval is needed / 보호자 승인이 필요합니다",
    ko: `${child?.display_name ?? "자녀"} 학생이 ${teacherName} 선생님과 앱 밖에서 계속 배우고 싶어 합니다.\n승인하면 선생님의 연락처가 자녀가 아닌 보호자님께 전달됩니다.\n\n${SITE_URL}/`,
    en: `${child?.display_name ?? "Your child"} would like to continue with ${teacherName} outside the app.\nIf you approve, the teacher's contact goes to you, not your child.\n\n${SITE_URL}/`,
  });
}
