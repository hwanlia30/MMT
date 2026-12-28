import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { getFx } from "@/lib/currency-server";
import { Won } from "@/components/pricing/Won";
import { VerifiedBadge } from "@/components/teacher/VerifiedBadge";
import { lengthFor, priceFor, tokenText, tokensFor } from "@/lib/pricing";
import { createClient } from "@/lib/supabase/server";
import { loadTeachers, ratingText } from "@/lib/teachers";
import { resendToTeacher } from "./actions";

// After a missed deadline (tokens already returned): send the same recording
// to another teacher of this instrument.
export async function MissedDeadline({
  requestId,
  instrumentId,
  durationSeconds,
  usedTeacherIds,
}: {
  requestId: string;
  instrumentId: number;
  durationSeconds: number;
  usedTeacherIds: string[];
}) {
  const t = await getT();
  const supabase = await createClient();
  const [{ teachers }, fx] = await Promise.all([loadTeachers(supabase), getFx()]);
  const length = lengthFor(durationSeconds);
  const options = teachers.filter((tc) => tc.instrument_ids.includes(instrumentId) && tc.prices && !usedTeacherIds.includes(tc.id));

  return (
    <section className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4">
      <div>
        <h2 className="font-semibold">{t("Your teacher missed the deadline")}</h2>
        <p className="text-sm text-zinc-700">
          {t("We're sorry. Your tokens are back in your account. You can send the same recording to another teacher; it's charged at their price.")}
        </p>
      </div>
      {options.length === 0 ? (
        <p className="text-sm text-zinc-600">{t("No other teachers for this instrument right now.")}</p>
      ) : (
        <form action={resendToTeacher} className="space-y-2">
          <input type="hidden" name="request_id" value={requestId} />
          {options.map((tc) => {
            const won = priceFor(tc.prices!, length);
            return (
              <label key={tc.id} className="flex flex-wrap items-center gap-2 rounded-md border border-zinc-200 bg-white p-3 text-sm">
                <input type="radio" name="instructor_id" value={tc.id} required />
                <span className="font-medium">{tc.display_name ?? t("Teacher")}</span>
                <VerifiedBadge badge={tc.badge} />
                <span className="text-zinc-500">{ratingText(tc.rating, t)}</span>
                <span className="ml-auto">
                  <Won won={won} fx={fx} short /> · {tokenText(tokensFor(won), t)}
                </span>
              </label>
            );
          })}
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn-press rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700">
              {t("Send to this teacher")}
            </button>
            <Link href="/tokens" className="text-sm underline">
              {t("Need more tokens? Buy tokens")}
            </Link>
          </div>
        </form>
      )}
    </section>
  );
}
