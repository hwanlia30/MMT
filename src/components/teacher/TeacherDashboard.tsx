import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { busyUntil, formatDay, todayKst, type BusyRange } from "@/lib/busy";
import { dueIn, formatKst, isOverdue } from "@/lib/critiques";
import { feePercent, formatWon, teacherEarns } from "@/lib/pricing";
import { instructorPieceLabel, studentLabel, type InstructorRequest } from "@/lib/requests";
import { createClient, type Profile } from "@/lib/supabase/server";

const WAITING = ["unassigned", "assigned", "in_progress"];

const CARDS = [
  { href: "/critiques", title: "Requests", text: "Every critique sent to you, waiting and delivered." },
  { href: "/teach/availability", title: "Busy dates", text: "Mark days you can't take new critiques." },
  { href: "/library/new", title: "Upload a video", text: "Add a performance to your portfolio." },
  { href: "/account", title: "Edit profile", text: "Instruments, background and sample critique." },
];

// The teacher's home screen.
export async function TeacherDashboard({ profile }: { profile: Profile }) {
  const t = await getT();
  const supabase = await createClient();
  const today = todayKst(); // after createClient, which marks request-time work
  // This month, in Korean time.
  const monthStart = `${today.slice(0, 7)}-01T00:00:00+09:00`;
  const [{ data, error }, { data: busy }, { data: delivered }] = await Promise.all([
    supabase.rpc("instructor_requests"),
    supabase.from("instructor_busy_dates").select("id, starts_on, ends_on, note").eq("instructor_id", profile.id).gte("ends_on", today).returns<BusyRange[]>(),
    supabase
      .from("critique_requests")
      .select("price_won, critiques!inner(delivered_at)")
      .eq("instructor_id", profile.id)
      .gte("critiques.delivered_at", monthStart)
      .returns<{ price_won: number | null }[]>(),
  ]);
  const month = (delivered ?? []).reduce(
    (m, r) => ({ count: m.count + 1, paid: m.paid + (r.price_won ?? 0), earned: m.earned + (r.price_won ? teacherEarns(r.price_won) : 0) }),
    { count: 0, paid: 0, earned: 0 },
  );
  const monthName = new Date(monthStart).toLocaleDateString(t.locale === "ko" ? "ko-KR" : "en-US", { timeZone: "Asia/Seoul", month: "long" });
  const waiting = ((data ?? []) as InstructorRequest[])
    .filter((r) => WAITING.includes(r.status))
    .sort((a, b) => (a.due_at ?? "9999").localeCompare(b.due_at ?? "9999"));
  const until = busyUntil(busy ?? [], today);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-extrabold tracking-tight">{t("Teacher dashboard")}</h1>
          <p className="text-zinc-600">
            {error
              ? t("Could not load your requests: {error}", { error: error.message })
              : waiting.length === 0
                ? t("No critiques are waiting for you.")
                : t(waiting.length === 1 ? "{n} critique is waiting for you." : "{n} critiques are waiting for you.", { n: waiting.length })}
          </p>
        </div>
        <Link
          href="/teach/availability"
          className={`rounded-full px-3 py-1 text-sm font-medium ${until ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900"}`}
        >
          {until ? t("Busy until {day}", { day: formatDay(until, t.locale) }) : t("Taking critiques now")}
        </Link>
      </div>

      <section className="space-y-3">
        <h2 className="font-semibold">{t("Earnings in {month}", { month: monthName })}</h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          {[
            ["Critiques delivered", String(month.count)],
            ["Students paid", formatWon(month.paid)],
            ["You earned", formatWon(month.earned)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-zinc-200 bg-white p-4">
              <dt className="text-sm text-zinc-600">{t(k)}</dt>
              <dd className={`text-2xl font-bold ${k === "You earned" ? "text-emerald-800" : ""}`}>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-zinc-500">
          {t("You earn {you}% of what students pay; VirtuosoConnect keeps {fee}%. During the pilot no real payments are made.", { you: 100 - feePercent, fee: feePercent })}
        </p>
      </section>

      {waiting.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">{t("Next up")}</h2>
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white">
            {waiting.slice(0, 3).map((r) => (
              <li key={r.request_id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-medium">
                    {studentLabel(r, t)} · {instructorPieceLabel(r)}
                  </p>
                  {r.due_at && (
                    <p className="text-sm text-zinc-600">
                      {t("Due {date}", { date: formatKst(r.due_at, t.locale) })}{" "}
                      <span className={`ml-1 rounded px-2 py-0.5 text-xs ${isOverdue(r.due_at) ? "bg-red-100 text-red-800" : "bg-zinc-100"}`}>
                        {dueIn(r.due_at, t)}
                      </span>
                    </p>
                  )}
                </div>
                <Link
                  href={`/critiques/${r.request_id}/studio`}
                  className="btn-press rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700"
                >
                  {t("Open in Studio")}
                </Link>
              </li>
            ))}
          </ul>
          {waiting.length > 3 && (
            <Link href="/critiques" className="text-sm text-zinc-600 underline">
              {t("See all {n} requests", { n: waiting.length })}
            </Link>
          )}
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CARDS.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="group flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-900 hover:shadow-md"
          >
            <h2 className="font-bold">{t(c.title)}</h2>
            <p className="flex-1 text-sm text-zinc-600">{t(c.text)}</p>
            <span className="text-sm font-semibold group-hover:underline">{t("Open →")}</span>
          </Link>
        ))}
      </div>

      <Link href={`/teachers/${profile.id}`} className="inline-block text-sm font-medium text-zinc-700 underline">
        {t("See your portfolio as students see it")}
      </Link>
    </div>
  );
}
