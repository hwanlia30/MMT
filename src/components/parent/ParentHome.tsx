import Link from "next/link";
import { StatusMessages } from "@/components/auth/AuthForms";
import { answerOffsite } from "@/components/parent/actions";
import { formatKst } from "@/lib/critiques";
import { getT } from "@/lib/i18n/server";
import { createClient, type Profile } from "@/lib/supabase/server";

type OffsiteRequest = {
  match_id: number;
  student_name: string | null;
  instructor_name: string | null;
  requested_at: string;
  approved_at: string | null;
  contact_kind: string | null;
  contact_value: string | null;
};

// A parent's home: linked children, "continue outside the app" requests to
// approve, and the chats they can read.
export async function ParentHome({
  profile,
  searchParams,
}: {
  profile: Profile;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = await getT();
  const supabase = await createClient();
  // Link any child who named this (confirmed) email.
  await supabase.rpc("claim_guardian_links");
  const [{ data: children }, { data: requests }] = await Promise.all([
    supabase.rpc("my_children"),
    supabase.rpc("parent_offsite_requests"),
  ]);
  const kids = (children ?? []) as { student_id: string; display_name: string | null }[];
  const asks = (requests ?? []) as OffsiteRequest[];
  const contactLabel = (k: string | null) => (k === "kakao" ? t("KakaoTalk ID") : k === "phone" ? t("Phone") : t("Email"));

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-extrabold tracking-tight">
          {profile.display_name ? t("Welcome, {name}", { name: profile.display_name }) : t("Welcome")}
        </h1>
        <p className="text-zinc-600">{t("Your parent or guardian account.")}</p>
      </div>
      <StatusMessages searchParams={searchParams} />

      <section className="space-y-2">
        <h2 className="font-semibold">{t("Your children")}</h2>
        {kids.length === 0 ? (
          <p className="rounded-lg border border-zinc-200 bg-white p-4 text-sm text-zinc-600">
            {t("No child is linked yet. Your child adds this email as their parent or guardian when they sign up (or on their Profile page). Make sure you've confirmed your email.")}
          </p>
        ) : (
          <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
            {kids.map((k) => (
              <li key={k.student_id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                <span className="font-medium">{k.display_name ?? t("Student")}</span>
                <Link href="/messages" className="underline">
                  {t("Read their chats")}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">{t("Continuing outside the app")}</h2>
        <p className="text-sm text-zinc-600">
          {t("When your child wants to continue with a teacher outside VirtuosoConnect, you decide. If you approve, the teacher's contact comes to you, and the teacher sees your name and email, not your child's.")}
        </p>
        {asks.length === 0 ? (
          <p className="text-sm text-zinc-500">{t("No requests.")}</p>
        ) : (
          <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
            {asks.map((a) => (
              <li key={a.match_id} className="space-y-2 p-4 text-sm">
                <p>
                  {t("{child} would like to continue with {teacher} outside the app.", {
                    child: a.student_name ?? t("Your child"),
                    teacher: a.instructor_name ?? t("a teacher"),
                  })}{" "}
                  <span className="text-zinc-500">{formatKst(a.requested_at, t.locale)}</span>
                </p>
                {a.approved_at ? (
                  <p className="rounded-md bg-emerald-50 p-2 text-emerald-900">
                    {a.contact_value ? (
                      <>
                        {t("Approved. The teacher's contact:")} <span className="font-medium">{contactLabel(a.contact_kind)}: {a.contact_value}</span>
                      </>
                    ) : (
                      t("Approved. The teacher no longer shares a contact; please use the in-app chat.")
                    )}
                  </p>
                ) : (
                  <form action={answerOffsite} className="flex flex-wrap gap-2">
                    <input type="hidden" name="match" value={a.match_id} />
                    <button name="approve" value="yes" className="btn-press rounded-md bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-700">
                      {t("Approve")}
                    </button>
                    <button name="approve" value="no" className="rounded-md border border-zinc-300 px-3 py-1.5 font-medium hover:bg-zinc-100">
                      {t("Decline, keep it in the app")}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-zinc-500">
          {t("Lessons and payments outside the app aren't covered by VirtuosoConnect's payment protection and refunds.")}
        </p>
      </section>
    </div>
  );
}
