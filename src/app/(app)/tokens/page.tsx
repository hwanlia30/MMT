import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { StatusMessages } from "@/components/auth/AuthForms";
import { SetupNotice } from "@/components/SetupNotice";
import { getT } from "@/lib/i18n/server";
import { tokenText } from "@/lib/pricing";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { isTossTestKey } from "@/lib/tokens";
import { hasToss, tossClientKey } from "@/lib/toss";
import { Checkout } from "./Checkout";

export default async function TokensPage({ searchParams }: PageProps<"/tokens">) {
  const t = await getT();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("Buy tokens")}</h1>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">{t("Loading…")}</p>}>
          <BuyTokens searchParams={searchParams} />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function BuyTokens({ searchParams }: Pick<PageProps<"/tokens">, "searchParams">) {
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");
  const t = await getT();
  if (profile.role !== "student") {
    return <p className="text-sm text-zinc-600">{t("Tokens are for students' critiques. Sign in with a student account to buy them.")}</p>;
  }
  const supabase = await createClient();
  const { data: balance } = await supabase.rpc("credit_balance");

  return (
    <>
      {isTossTestKey(tossClientKey) && (
        <p className="rounded-md border border-sky-300 bg-sky-50 p-3 text-sm font-medium text-sky-900">
          {t("Test mode, no real money. Use Toss's test card details; nothing is charged.")}
        </p>
      )}
      <StatusMessages searchParams={searchParams} />
      <p className="text-sm text-zinc-700">
        {t("You have {tokens}.", { tokens: tokenText(balance ?? 0, t) })} {t("1 token = ₩100. Teachers set their price by recording length.")}
      </p>
      <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">{t("A parent or guardian should complete payment.")}</p>
      {hasToss ? (
        <Checkout clientKey={tossClientKey} customerKey={profile.id} customerName={profile.display_name ?? ""} />
      ) : (
        <p className="rounded-md border border-zinc-200 bg-white p-4 text-sm text-zinc-600">
          {t("Card payments aren't set up yet. Ask the VirtuosoConnect team to add tokens to your account.")}
        </p>
      )}
      <p className="text-sm text-zinc-600">
        <Link href="/account#purchases" className="underline">
          {t("See your purchase history")}
        </Link>
      </p>
    </>
  );
}
