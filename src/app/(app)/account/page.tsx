import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { MUSICIAN_TYPES, formatKst } from "@/lib/critiques";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { COUNTRIES } from "@/lib/currency";
import { getCountryCookie, getT } from "@/lib/i18n/server";
import { StatusMessages } from "@/components/auth/AuthForms";
import { PriceEditor } from "@/components/pricing/PriceEditor";
import { formatWon, type TeacherPrices } from "@/lib/pricing";
import { packById, packTokens } from "@/lib/tokens";
import { CRITIQUE_LANGUAGES, MAX_EDUCATION, MAX_LINKS, parseEducation } from "@/lib/profile";
import { Verification } from "./Verification";
import { saveOffsite, setGuardian } from "./actions";
import { addPerformanceLink, removePerformanceLink, savePrices, updateProfile } from "./actions";

const field = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";
const label = "block space-y-1 text-sm font-medium";

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const t = await getT();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("My account")}</h1>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading…")}</p>}>
          <StatusMessages searchParams={searchParams} />
          <Account />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

type Me = {
  id: string;
  role: string;
  display_name: string | null;
  instrument_ids: number[];
  background: string | null;
  sample_critique: string | null;
  musician_type: string | null;
  education: unknown;
  teaching_years: number | null;
  ensembles: string | null;
  languages: string[];
  country: string | null;
  suspended: boolean;
};

async function Account() {
  const t = await getT();
  const { profile, email } = await getCurrentUser();
  if (!profile) redirect("/login");
  const supabase = await createClient();
  const [{ data: me }, { data: instruments }, { data: matches }, { data: prices }, { data: links }, { data: contact }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, role, display_name, instrument_ids, background, sample_critique, musician_type, suspended, education, teaching_years, ensembles, languages, country")
      .eq("id", profile.id)
      .single<Me>(),
    supabase.from("instruments").select("id, name").order("id"),
    supabase.rpc("list_matches"),
    supabase.from("teacher_prices").select("price_5, price_10, price_15").eq("instructor_id", profile.id).maybeSingle<TeacherPrices>(),
    supabase.from("teacher_links").select("id, title, url").eq("instructor_id", profile.id).order("created_at"),
    supabase.from("teacher_contacts").select("accepts_offsite, contact_kind, contact_value").eq("instructor_id", profile.id).maybeSingle(),
  ]);
  if (!me) return null;
  const education = parseEducation(me.education);
  const browserCountry = me.country ? null : await getCountryCookie();
  const teachers = (matches ?? []) as { id: number; created_at: string; mode: "chat" | "outside"; instructor_name: string | null }[];

  return (
    <>
      {me.suspended && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          {t("Your account is suspended after a report. Contact the VirtuosoConnect team.")}
        </p>
      )}
      <form action={updateProfile} className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
        <input type="hidden" name="role" value={me.role} />
        <p className="text-sm text-zinc-600">
          {email} · <span className="capitalize">{t(me.role === "instructor" ? "teacher" : me.role)}</span>
        </p>
        <label className={label}>
          <span>{t("Name")}</span>
          <input name="display_name" defaultValue={me.display_name ?? ""} maxLength={100} className={field} />
        </label>

        <label className={label}>
          <span>{t("Country")}</span>
          <select name="country" defaultValue={me.country ?? browserCountry ?? ""} className={`${field} max-w-xs`}>
            <option value="">{t("Not set (prices in won)")}</option>
            {COUNTRIES.map(([code, name]) => (
              <option key={code} value={code}>
                {t(name)}
              </option>
            ))}
          </select>
          <span className="block text-xs font-normal text-zinc-500">
            {t("Prices are shown in your country's currency as a guide. Critiques are always charged in won.")}
          </span>
        </label>

        {me.role === "instructor" && (
          <>
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">{t("Instruments you teach")}</legend>
              <p className="text-xs text-zinc-500">{t("Students can only send you recordings for these instruments.")}</p>
              <div className="flex flex-wrap gap-4 pt-1">
                {(instruments ?? []).map((i) => (
                  <label key={i.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="instrument_ids" value={i.id} defaultChecked={me.instrument_ids.includes(i.id)} />
                    {t(i.name)}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className={label}>
              <span>{t("Background")}</span>
              <textarea
                name="background"
                rows={4}
                maxLength={2000}
                defaultValue={me.background ?? ""}
                className={field}
                placeholder={t("Where you studied, where you perform, which programs and auditions you know well.")}
              />
            </label>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t("Education")}</legend>
              <p className="text-xs text-zinc-500">{t("School and degree, e.g. \"Seoul National University\" and \"M.M. Violin Performance\".")}</p>
              {Array.from({ length: MAX_EDUCATION }, (_, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-2">
                  <input name="edu_school" aria-label={t("School {n}", { n: i + 1 })} placeholder={t("School")} maxLength={120} defaultValue={education[i]?.school ?? ""} className={field} />
                  <input name="edu_degree" aria-label={t("Degree {n}", { n: i + 1 })} placeholder={t("Degree")} maxLength={120} defaultValue={education[i]?.degree ?? ""} className={field} />
                </div>
              ))}
            </fieldset>
            <label className={label}>
              <span>{t("Years of teaching experience")}</span>
              <input name="teaching_years" type="number" min={0} max={80} defaultValue={me.teaching_years ?? ""} className={`${field} max-w-32`} />
            </label>
            <label className={label}>
              <span>{t("Orchestras, ensembles and organizations")}</span>
              <textarea
                name="ensembles"
                rows={3}
                maxLength={1000}
                defaultValue={me.ensembles ?? ""}
                className={field}
                placeholder={t("One per line, e.g. KBS Symphony Orchestra (second violin, since 2019)")}
              />
            </label>
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">{t("Languages you can critique in")}</legend>
              <div className="flex flex-wrap gap-4 pt-1">
                {CRITIQUE_LANGUAGES.map(([code, name]) => (
                  <label key={code} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="languages" value={code} defaultChecked={me.languages.includes(code)} />
                    {t(name)}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className={label}>
              <span>{t("Sample critique")}</span>
              <textarea
                name="sample_critique"
                rows={4}
                maxLength={3000}
                defaultValue={me.sample_critique ?? ""}
                className={field}
                placeholder={t("A short example of how you give feedback, so students can tell whether your style suits them.")}
              />
            </label>
          </>
        )}

        {me.role === "student" && (
          <label className={label}>
            <span>{t("Which describes you best?")}</span>
            <select name="musician_type" defaultValue={me.musician_type ?? ""} className={field}>
              <option value="">{t("Prefer not to say")}</option>
              {MUSICIAN_TYPES.map(([value, text]) => (
                <option key={value} value={value}>
                  {t(text)}
                </option>
              ))}
            </select>
          </label>
        )}

        <button className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">{t("Save")}</button>
        {me.role === "instructor" && (
          <Link href={`/teachers/${me.id}`} className="ml-4 text-sm underline">
            {t("View my public profile")}
          </Link>
        )}
      </form>

      {me.role === "instructor" && <PriceEditor prices={prices ?? null} action={savePrices} />}

      {me.role === "instructor" && (
        <section id="links" className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
          <div>
            <h2 className="font-semibold">{t("More performance videos")}</h2>
            <p className="text-sm text-zinc-600">
              {t("Links to your performances on YouTube or similar. They show on your portfolio as links, free for everyone.")}
            </p>
          </div>
          {(links ?? []).length > 0 && (
            <ul className="divide-y divide-zinc-200 rounded-md border border-zinc-200">
              {(links ?? []).map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate underline">
                    {l.title}
                  </a>
                  <form action={removePerformanceLink}>
                    <input type="hidden" name="id" value={l.id} />
                    <button className="btn-press rounded-md border border-zinc-300 px-2.5 py-1 text-xs hover:bg-zinc-50">{t("Remove")}</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          {(links ?? []).length < MAX_LINKS && (
            <form action={addPerformanceLink} className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <input name="title" required maxLength={120} placeholder={t("Title, e.g. Sibelius Concerto, Seoul Arts Center 2025")} aria-label={t("Link title")} className={field} />
                <input name="url" type="url" required placeholder="https://www.youtube.com/watch?v=…" aria-label={t("Link address")} className={field} />
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="rights" required className="mt-1" />
                {t("These are my own performances, or I have permission to share them.")}
              </label>
              <button className="btn-press rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">{t("Add link")}</button>
            </form>
          )}
        </section>
      )}

      {me.role === "instructor" && (
        <section id="offsite" className="space-y-3 rounded-lg border border-zinc-200 bg-white p-6">
          <div>
            <h2 className="font-semibold">{t("Students outside the app")}</h2>
            <p className="text-sm text-zinc-600">
              {t("After your critique, a student can choose to continue outside VirtuosoConnect. Your contact is never public: it's shown only to a student who picks that option, and only if you accept.")}
            </p>
            <p className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-950">
              {t("Keep lessons professional and keep messages on the platform where possible. For students under 18, a parent or guardian approves first and you get their contact, not the child's.")}
            </p>
          </div>
          <form action={saveOffsite} className="space-y-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="accepts" defaultChecked={contact?.accepts_offsite ?? false} />
              {t("I accept students outside the app")}
            </label>
            <div className="grid gap-2 sm:grid-cols-[12rem_1fr]">
              <select name="kind" defaultValue={contact?.contact_kind ?? "kakao"} aria-label={t("Contact type")} className={field}>
                <option value="kakao">{t("KakaoTalk ID")}</option>
                <option value="email">{t("Email")}</option>
                <option value="phone">{t("Phone")}</option>
              </select>
              <input name="value" defaultValue={contact?.contact_value ?? ""} maxLength={200} placeholder={t("What to share, e.g. your KakaoTalk ID")} aria-label={t("Contact to share")} className={field} />
            </div>
            <button className="btn-press rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">{t("Save")}</button>
          </form>
        </section>
      )}

      {me.role === "instructor" && <Verification userId={me.id} />}

      {me.role === "student" && <Guardian studentId={me.id} />}

      {me.role === "student" && <Purchases studentId={me.id} />}

      {me.role === "student" && (
        <section className="space-y-2">
          <h2 className="font-semibold">{t("Teachers you chose to continue with")}</h2>
          {teachers.length === 0 ? (
            <p className="text-sm text-zinc-600">{t("None yet. After a critique, you can choose to continue with that teacher.")}</p>
          ) : (
            <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
              {teachers.map((m) => (
                <li key={m.id} className="flex flex-wrap justify-between gap-2 p-4 text-sm">
                  <span className="font-medium">{m.instructor_name ?? t("Teacher")}</span>
                  <span className="text-zinc-600">
                    {m.mode === "outside" ? t("Outside the app") : t("On VirtuosoConnect")} · {t("since {date}", { date: formatKst(m.created_at, t.locale) })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

// Students under 18 have a parent or guardian, who links a parent account
// with the email given here.
async function Guardian({ studentId }: { studentId: string }) {
  const t = await getT();
  const supabase = await createClient();
  const [{ data: me }, { data: link }] = await Promise.all([
    supabase.from("profiles").select("is_minor").eq("id", studentId).single(),
    supabase.from("guardian_links").select("guardian_email, parent_id, linked_at").eq("student_id", studentId).maybeSingle(),
  ]);
  const linked = !!link?.parent_id;
  return (
    <section id="guardian" className="space-y-3 rounded-lg border border-zinc-200 bg-white p-6">
      <h2 className="font-semibold">{t("Parent or guardian")}</h2>
      {linked ? (
        <p className="text-sm text-zinc-700">
          {t("Linked to {email}. They can read your chats and approve contacting a teacher outside the app.", { email: link!.guardian_email })}
        </p>
      ) : (
        <>
          <p className="text-sm text-zinc-600">
            {me?.is_minor
              ? link
                ? t("We invited {email}. Once they create a parent account with that email, your accounts are linked.", { email: link.guardian_email })
                : t("You're under 18. Add your parent or guardian's email so we can invite them.")
              : t("If you're under 18, add your parent or guardian's email. They can read your chats, and they approve before you contact a teacher outside the app.")}
          </p>
          <form action={setGuardian} className="flex flex-wrap gap-2">
            <input
              name="guardian_email"
              type="email"
              required
              defaultValue={link?.guardian_email ?? ""}
              placeholder={t("Parent or guardian's email")}
              aria-label={t("Parent or guardian's email")}
              className={`${field} max-w-sm`}
            />
            <button className="btn-press rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">
              {me?.is_minor ? t("Send the invitation") : t("I'm under 18: invite them")}
            </button>
          </form>
        </>
      )}
    </section>
  );
}

// Tokens bought with Toss Payments.
async function Purchases({ studentId }: { studentId: string }) {
  const t = await getT();
  const supabase = await createClient();
  const { data } = await supabase
    .from("token_orders")
    .select("order_id, pack_id, amount_won, tokens, paid_at")
    .eq("user_id", studentId)
    .eq("status", "paid")
    .order("paid_at", { ascending: false })
    .limit(50);
  const rows = data ?? [];
  return (
    <section id="purchases" className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">{t("Purchase history")}</h2>
        <Link href="/tokens" className="text-sm underline">
          {t("Buy tokens")}
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-600">{t("No purchases yet.")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-xs text-zinc-500">
              <tr>
                <th className="p-3 font-medium">{t("Date")}</th>
                <th className="p-3 font-medium">{t("Pack")}</th>
                <th className="p-3 font-medium">{t("Amount")}</th>
                <th className="p-3 font-medium">{t("Tokens")}</th>
                <th className="p-3 font-medium">{t("Order ID")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {rows.map((r) => {
                const pack = packById(r.pack_id);
                return (
                  <tr key={r.order_id}>
                    <td className="p-3 whitespace-nowrap">{r.paid_at ? formatKst(r.paid_at, t.locale) : "—"}</td>
                    <td className="p-3">{pack ? t("{n} tokens", { n: packTokens(pack).toLocaleString("en-US") }) : r.pack_id}</td>
                    <td className="p-3 whitespace-nowrap">{formatWon(r.amount_won)}</td>
                    <td className="p-3">{r.tokens.toLocaleString("en-US")}</td>
                    <td className="p-3 font-mono text-xs">{r.order_id}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
