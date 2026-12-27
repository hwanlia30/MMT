import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { formatKst } from "@/lib/critiques";
import { LIBRARY_SELECT, LIBRARY_STATUS_LABELS, libraryPieceLabel, type LibraryVideo } from "@/lib/library";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { setHidden } from "../actions";

export default async function MyLibraryPage({ searchParams }: PageProps<"/library/mine">) {
  const t = await getT();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("My videos")}</h1>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading…")}</p>}>
          <Mine searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Mine({ searchParams }: Pick<PageProps<"/library/mine">, "searchParams">) {
  const t = await getT();
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");
  const { submitted } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("library_videos")
    .select(LIBRARY_SELECT)
    .eq("instructor_id", profile.id)
    .order("created_at", { ascending: false })
    .returns<LibraryVideo[]>();

  return (
    <>
      {submitted && (
        <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">
          {t("Sent for review. It appears in the library once the VirtuosoConnect team approves it.")}
        </p>
      )}
      <Link href="/library/new" className="inline-block rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">
        {t("Add a performance")}
      </Link>
      {(data ?? []).length === 0 ? (
        <p className="text-sm text-zinc-600">{t("No uploads yet.")}</p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
          {(data ?? []).map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <span>
                <Link href={`/library/${v.id}`} className="font-medium hover:underline">
                  {v.title}
                </Link>
                <span className="block text-zinc-600">
                  {libraryPieceLabel(v)} · {t("added {date}", { date: formatKst(v.created_at, t.locale) })}
                </span>
                {v.review_note && <span className="block text-amber-800">{t("Note from the team:")} {v.review_note}</span>}
              </span>
              <span className="flex items-center gap-2">
                <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs">{t(LIBRARY_STATUS_LABELS[v.status])}</span>
                {(v.status === "published" || v.status === "hidden") && (
                  <form action={setHidden}>
                    <input type="hidden" name="id" value={v.id} />
                    <input type="hidden" name="hidden" value={String(v.status === "published")} />
                    <button className="text-xs underline">{v.status === "published" ? t("Hide") : t("Show again")}</button>
                  </form>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
