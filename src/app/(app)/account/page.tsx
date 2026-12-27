import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { MUSICIAN_TYPES, formatKst } from "@/lib/critiques";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { StatusMessages } from "@/components/auth/AuthForms";
import { PriceEditor } from "@/components/pricing/PriceEditor";
import type { TeacherPrices } from "@/lib/pricing";
import { CRITIQUE_LANGUAGES, MAX_EDUCATION, MAX_LINKS, parseEducation } from "@/lib/profile";
import { addPerformanceLink, removePerformanceLink, savePrices, updateProfile } from "./actions";

const field = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";
const label = "block space-y-1 text-sm font-medium";

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">My account</h1>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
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
  suspended: boolean;
};

async function Account() {
  const { profile, email } = await getCurrentUser();
  if (!profile) redirect("/login");
  const supabase = await createClient();
  const [{ data: me }, { data: instruments }, { data: matches }, { data: prices }, { data: links }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, role, display_name, instrument_ids, background, sample_critique, musician_type, suspended, education, teaching_years, ensembles, languages")
      .eq("id", profile.id)
      .single<Me>(),
    supabase.from("instruments").select("id, name").order("id"),
    supabase.rpc("list_matches"),
    supabase.from("teacher_prices").select("price_5, price_10, price_15").eq("instructor_id", profile.id).maybeSingle<TeacherPrices>(),
    supabase.from("teacher_links").select("id, title, url").eq("instructor_id", profile.id).order("created_at"),
  ]);
  if (!me) return null;
  const education = parseEducation(me.education);
  const teachers = (matches ?? []) as { id: number; created_at: string; instructor_name: string | null; instructor_email: string }[];

  return (
    <>
      {me.suspended && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          Your account is suspended after a report. Contact the VirtuosoConnect team.
        </p>
      )}
      <form action={updateProfile} className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
        <input type="hidden" name="role" value={me.role} />
        <p className="text-sm text-zinc-600">
          {email} · <span className="capitalize">{me.role === "instructor" ? "teacher" : me.role}</span>
        </p>
        <label className={label}>
          <span>Name</span>
          <input name="display_name" defaultValue={me.display_name ?? ""} maxLength={100} className={field} />
        </label>

        {me.role === "instructor" && (
          <>
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Instruments you teach</legend>
              <p className="text-xs text-zinc-500">Students can only send you recordings for these instruments.</p>
              <div className="flex flex-wrap gap-4 pt-1">
                {(instruments ?? []).map((i) => (
                  <label key={i.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="instrument_ids" value={i.id} defaultChecked={me.instrument_ids.includes(i.id)} />
                    {i.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className={label}>
              <span>Background</span>
              <textarea
                name="background"
                rows={4}
                maxLength={2000}
                defaultValue={me.background ?? ""}
                className={field}
                placeholder="Where you studied, where you perform, which programs and auditions you know well."
              />
            </label>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Education</legend>
              <p className="text-xs text-zinc-500">School and degree, e.g. &ldquo;Seoul National University&rdquo; and &ldquo;M.M. Violin Performance&rdquo;.</p>
              {Array.from({ length: MAX_EDUCATION }, (_, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-2">
                  <input name="edu_school" aria-label={`School ${i + 1}`} placeholder="School" maxLength={120} defaultValue={education[i]?.school ?? ""} className={field} />
                  <input name="edu_degree" aria-label={`Degree ${i + 1}`} placeholder="Degree" maxLength={120} defaultValue={education[i]?.degree ?? ""} className={field} />
                </div>
              ))}
            </fieldset>
            <label className={label}>
              <span>Years of teaching experience</span>
              <input name="teaching_years" type="number" min={0} max={80} defaultValue={me.teaching_years ?? ""} className={`${field} max-w-32`} />
            </label>
            <label className={label}>
              <span>Orchestras, ensembles and organizations</span>
              <textarea
                name="ensembles"
                rows={3}
                maxLength={1000}
                defaultValue={me.ensembles ?? ""}
                className={field}
                placeholder="One per line, e.g. KBS Symphony Orchestra (second violin, since 2019)"
              />
            </label>
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Languages you can critique in</legend>
              <div className="flex flex-wrap gap-4 pt-1">
                {CRITIQUE_LANGUAGES.map(([code, name]) => (
                  <label key={code} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="languages" value={code} defaultChecked={me.languages.includes(code)} />
                    {name}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className={label}>
              <span>Sample critique</span>
              <textarea
                name="sample_critique"
                rows={4}
                maxLength={3000}
                defaultValue={me.sample_critique ?? ""}
                className={field}
                placeholder="A short example of how you give feedback, so students can tell whether your style suits them."
              />
            </label>
          </>
        )}

        {me.role === "student" && (
          <label className={label}>
            <span>Which describes you best?</span>
            <select name="musician_type" defaultValue={me.musician_type ?? ""} className={field}>
              <option value="">Prefer not to say</option>
              {MUSICIAN_TYPES.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </label>
        )}

        <button className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">Save</button>
        {me.role === "instructor" && (
          <Link href={`/teachers/${me.id}`} className="ml-4 text-sm underline">
            View my public profile
          </Link>
        )}
      </form>

      {me.role === "instructor" && <PriceEditor prices={prices ?? null} action={savePrices} />}

      {me.role === "instructor" && (
        <section id="links" className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
          <div>
            <h2 className="font-semibold">More performance videos</h2>
            <p className="text-sm text-zinc-600">
              Links to your performances on YouTube or similar. They show on your portfolio as links, free for everyone.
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
                    <button className="btn-press rounded-md border border-zinc-300 px-2.5 py-1 text-xs hover:bg-zinc-50">Remove</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          {(links ?? []).length < MAX_LINKS && (
            <form action={addPerformanceLink} className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <input name="title" required maxLength={120} placeholder="Title, e.g. Sibelius Concerto, Seoul Arts Center 2025" aria-label="Link title" className={field} />
                <input name="url" type="url" required placeholder="https://www.youtube.com/watch?v=…" aria-label="Link address" className={field} />
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="rights" required className="mt-1" />
                These are my own performances, or I have permission to share them.
              </label>
              <button className="btn-press rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">Add link</button>
            </form>
          )}
        </section>
      )}

      {me.role === "student" && (
        <section className="space-y-2">
          <h2 className="font-semibold">Teachers you chose to continue with</h2>
          {teachers.length === 0 ? (
            <p className="text-sm text-zinc-600">None yet. After a critique, you can choose to continue with that teacher.</p>
          ) : (
            <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
              {teachers.map((m) => (
                <li key={m.id} className="flex flex-wrap justify-between gap-2 p-4 text-sm">
                  <span className="font-medium">{m.instructor_name ?? "Teacher"}</span>
                  <span className="text-zinc-600">
                    {m.instructor_email} · since {formatKst(m.created_at)}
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
