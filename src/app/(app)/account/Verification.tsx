import { getT } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import {
  RENEW_DAYS,
  VERIFICATION_SELECT,
  badgeText,
  daysUntil,
  formatDate,
  kstYear,
  proofText,
  ruleTitle,
  type Orchestra,
  type VerificationRequest,
} from "@/lib/verification";
import { VerifiedBadge } from "@/components/teacher/VerifiedBadge";
import { requestVerification } from "./actions";
import { VerificationForm } from "./VerificationForm";

// The teacher's verification: status, what's missing, and the request form.
export async function Verification({ userId }: { userId: string }) {
  const t = await getT();
  const supabase = await createClient();
  const [{ data: requests }, { data: ready }, { data: orchestras }] = await Promise.all([
    supabase
      .from("verification_requests")
      .select(VERIFICATION_SELECT)
      .eq("instructor_id", userId)
      .order("created_at", { ascending: false })
      .limit(5)
      .returns<VerificationRequest[]>(),
    supabase.rpc("verification_readiness").single<{ performance_videos: number; has_sample_critique: boolean }>(),
    supabase.from("orchestras").select("id, name, city, country").order("name").returns<Orchestra[]>(),
  ]);
  const list = requests ?? [];
  const active = list.find((r) => r.status === "approved" && r.expires_at && daysUntil(r.expires_at) > 0);
  const pending = list.find((r) => r.status === "pending");
  const latest = list[0];
  const expired = !active && latest?.status === "approved";
  const canRenew = active && daysUntil(active.expires_at!) < RENEW_DAYS;
  const videos = ready?.performance_videos ?? 0;
  const sample = ready?.has_sample_critique ?? false;
  const meetsBasics = videos > 0 && sample;

  return (
    <section id="verification" className="space-y-4 rounded-lg border border-zinc-200 bg-white p-6">
      <div>
        <h2 className="font-semibold">{t("Verified teacher badge")}</h2>
        <p className="text-sm text-zinc-600">
          {t("Verified teachers show a badge and come first in the library and on Musicians. You qualify with any one of: a music degree (bachelor's or higher), having performed as a soloist with a well-known orchestra, or being a current member of one.")}
        </p>
      </div>

      {active && (
        <div className="space-y-1 rounded-md bg-sky-50 p-3 text-sm text-sky-950">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            <VerifiedBadge badge={{ verified_year: kstYear(active.approved_at!) }} />
            {t("You're verified: {rule}.", { rule: ruleTitle(active.rule, t) })}
          </p>
          <p>{t("Your badge expires on {date}. We'll email you a month before.", { date: formatDate(active.expires_at!, t.locale) })}</p>
          {active.child_safety_checked_on && <p>{t("Child-safety check completed.")}</p>}
        </div>
      )}
      {pending && (
        <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-medium">{t("Your request is waiting for review.")}</p>
          <p>
            {ruleTitle(pending.rule, t)}: {proofText(pending.rule, pending.proof, orchestras ?? [], t)} · {t("sent {date}", { date: formatDate(pending.created_at, t.locale) })}
          </p>
        </div>
      )}
      {!pending && latest?.status === "rejected" && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-red-900">
          <p className="font-medium">{t("Your last request was not approved.")}</p>
          <p>
            {t("Reason")}: {latest.reject_reason}
          </p>
          <p>{t("You can send a new request with more proof.")}</p>
        </div>
      )}
      {!active && !pending && latest?.status === "removed" && latest.removed_reason !== "Renewed" && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-red-900">
          <p className="font-medium">{t("Your badge was removed.")}</p>
          <p>
            {t("Reason")}: {latest.removed_reason}
          </p>
        </div>
      )}
      {expired && !pending && (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">
          {t("Your badge ({badge}) has expired. Send a new request to renew it.", { badge: badgeText({ verified_year: kstYear(latest.approved_at!) }, t) })}
        </p>
      )}

      {!pending && (!active || canRenew) && (
        <>
          <ul className="space-y-1 text-sm">
            <li className={videos > 0 ? "text-emerald-800" : "text-zinc-600"}>
              {videos > 0 ? "✓" : "○"} {t("At least one performance video (a library video or a link above)")}
            </li>
            <li className={sample ? "text-emerald-800" : "text-zinc-600"}>
              {sample ? "✓" : "○"} {t("A sample critique in your profile")}
            </li>
          </ul>
          {meetsBasics ? (
            <>
              {canRenew && <p className="text-sm text-zinc-600">{t("Your badge expires soon. Renew it with up-to-date proof.")}</p>}
              <VerificationForm userId={userId} orchestras={orchestras ?? []} action={requestVerification} />
            </>
          ) : (
            <p className="text-sm text-zinc-600">{t("Add these first, then you can ask to be verified.")}</p>
          )}
        </>
      )}
    </section>
  );
}
