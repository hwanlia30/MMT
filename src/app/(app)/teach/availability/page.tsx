import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { StatusMessages } from "@/components/auth/AuthForms";
import { SetupNotice } from "@/components/SetupNotice";
import { MAX_BUSY_NOTE, busyUntil, formatDay, formatRange, todayKst, upcoming, type BusyRange } from "@/lib/busy";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { addBusyDates, removeBusyDates } from "./actions";

const input = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none";

export default function AvailabilityPage({ searchParams }: PageProps<"/teach/availability">) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Busy dates</h1>
        <p className="text-sm text-zinc-600">Days you can&apos;t take new critiques. Students see them on your portfolio.</p>
      </div>
      {hasSupabaseEnv ? (
        <Suspense fallback={<p className="text-sm text-zinc-600">Loading…</p>}>
          <StatusMessages searchParams={searchParams} />
          <Availability />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </div>
  );
}

async function Availability() {
  const { profile } = await getCurrentUser();
  if (!profile) redirect("/login");
  if (profile.role !== "instructor") redirect("/");

  const supabase = await createClient();
  const today = todayKst();
  const { data, error } = await supabase
    .from("instructor_busy_dates")
    .select("id, starts_on, ends_on, note")
    .eq("instructor_id", profile.id)
    .gte("ends_on", today)
    .order("starts_on")
    .returns<BusyRange[]>();
  if (error) return <p className="text-sm text-red-700">Could not load your busy dates: {error.message}</p>;
  const ranges = upcoming(data ?? [], today);
  const until = busyUntil(ranges, today);

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1.2fr] md:items-start">
      <form action={addBusyDates} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold">Add busy dates</h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-sm">
            <span className="text-zinc-600">From</span>
            <input type="date" name="starts_on" min={today} required className={input} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-zinc-600">To (optional)</span>
            <input type="date" name="ends_on" min={today} className={input} />
          </label>
        </div>
        <label className="block space-y-1 text-sm">
          <span className="text-zinc-600">Note (optional)</span>
          <input name="note" maxLength={MAX_BUSY_NOTE} placeholder="e.g. Recital week" className={input} />
        </label>
        <button className="btn-press w-full rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700">
          Add
        </button>
      </form>

      <div className="space-y-3">
        <p className={`inline-block rounded-full px-3 py-1 text-sm font-medium ${until ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900"}`}>
          {until ? `Students see: Busy until ${formatDay(until)}` : "Students see: Taking critiques now"}
        </p>
        {ranges.length === 0 ? (
          <p className="text-sm text-zinc-600">No upcoming busy dates.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white">
            {ranges.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 p-4 text-sm">
                <div>
                  <p className="font-medium">{formatRange(r)}</p>
                  {r.note && <p className="text-zinc-600">{r.note}</p>}
                </div>
                <form action={removeBusyDates}>
                  <input type="hidden" name="id" value={r.id} />
                  <button className="btn-press rounded-md border border-zinc-300 px-3 py-1.5 text-zinc-700 hover:bg-zinc-50">Remove</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <Link href={`/teachers/${profile.id}`} className="inline-block text-sm text-zinc-600 underline">
          See your portfolio as students see it
        </Link>
      </div>
    </div>
  );
}
