import { loadBadges } from "@/lib/verification";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupNotice } from "@/components/SetupNotice";
import { PRIVACY_VERSION } from "@/lib/critiques";
import { PRICE_TIERS, tokensFor, type TeacherPrices } from "@/lib/pricing";
import { getFx } from "@/lib/currency-server";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { loadComposerNames } from "@/lib/pieces";
import { SubmissionForm } from "./SubmissionForm";

export default async function NewCritiquePage({ searchParams }: PageProps<"/critiques/new">) {
  const t = await getT();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("Request a critique")}</h1>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading…")}</p>}>
          <NewCritique searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function NewCritique({ searchParams }: Pick<PageProps<"/critiques/new">, "searchParams">) {
  const t = await getT();
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");
  // Teachers have their own area; buying critiques is a student screen.
  if (profile.role !== "student") redirect("/");
  const params = await searchParams;

  const supabase = await createClient();
  const [balance, instruments, composers, instructors, ratings, prices, consents, fx, badges] = await Promise.all([
    supabase.rpc("credit_balance"),
    supabase.from("instruments").select("id, name").order("id"),
    loadComposerNames(supabase),
    supabase
      .from("profiles")
      .select("id, display_name, instrument_ids")
      .eq("role", "instructor")
      .eq("suspended", false)
      .order("display_name"),
    supabase.rpc("instructor_ratings"),
    supabase.from("teacher_prices").select("instructor_id, price_5, price_10, price_15").returns<(TeacherPrices & { instructor_id: string })[]>(),
    supabase
      .from("privacy_consents")
      .select("id", { count: "exact", head: true })
      .eq("user_id", profile.id)
      .eq("version", PRIVACY_VERSION),
    getFx(),
    loadBadges(supabase),
  ]);

  const credits = balance.data ?? 0;
  // Not even the cheapest critique (5 minutes at the lowest allowed price).
  if (credits < tokensFor(PRICE_TIERS[0].min)) {
    return (
      <div className="rounded-lg border border-zinc-200 bg-white p-6 text-sm">
        <p className="font-medium">{t("You need tokens to request a critique.")}</p>
        <Link href="/tokens" className="btn-press mt-3 inline-block rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700">
          {t("Buy tokens")}
        </Link>
        <p className="mt-3 text-zinc-600">
          {t("Your free account still lets you look at musicians' portfolios.")}{" "}
          <Link href="/teachers" className="underline">
            {t("Browse musicians")}
          </Link>
          {" · "}
          <Link href="/critiques" className="underline">
            {t("Back to my critiques")}
          </Link>
        </p>
      </div>
    );
  }

  const priceOf = new Map((prices.data ?? []).map((p) => [p.instructor_id, { price_5: p.price_5, price_10: p.price_10, price_15: p.price_15 }]));
  const ratingOf = new Map(
    ((ratings.data ?? []) as { instructor_id: string; average: number | null; ratings: number }[]).map((r) => [
      r.instructor_id,
      r.ratings ? `${r.average} (${r.ratings})` : null,
    ]),
  );
  // Arriving from a portfolio or library video: instrument, teacher and
  // piece can be filled in.

  return (
    <SubmissionForm
      instruments={(instruments.data ?? []).map((i) => ({ ...i, name: t(i.name) }))}
      fx={fx}
      composers={composers}
      instructors={(instructors.data ?? [])
        .map((i) => ({
          id: i.id,
          name: i.display_name || t("Teacher"),
          instrumentIds: i.instrument_ids ?? [],
          rating: ratingOf.get(i.id) ?? null,
          prices: priceOf.get(i.id) ?? null,
          verifiedYear: badges.get(i.id)?.verified_year ?? null,
        }))
        // verified teachers first
        .sort((a, b) => Number(Boolean(b.verifiedYear)) - Number(Boolean(a.verifiedYear)))}
      balance={credits}
      hasConsent={(consents.count ?? 0) > 0}
      initial={{
        instrumentId: one(params.instrument),
        instructorId: one(params.instructor),
        composer: one(params.composer),
        title: one(params.title),
        movement: one(params.movement),
      }}
    />
  );
}
