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
import { savePrices, updateProfile } from "./actions";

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
  suspended: boolean;
};

async function Account() {
  const { profile, email } = await getCurrentUser();
  if (!profile) redirect("/login");
  const supabase = await createClient();
  const [{ data: me }, { data: instruments }, { data: matches }, { data: prices }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, role, display_name, instrument_ids, background, sample_critique, musician_type, suspended")
      .eq("id", profile.id)
      .single<Me>(),
    supabase.from("instruments").select("id, name").order("id"),
    supabase.rpc("list_matches"),
    supabase.from("teacher_prices").select("price_5, price_10, price_15").eq("instructor_id", profile.id).maybeSingle<TeacherPrices>(),
  ]);
  if (!me) return null;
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
