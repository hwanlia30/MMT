import { formatKst } from "@/lib/critiques";
import { createClient } from "@/lib/supabase/server";
import {
  DOC_BUCKET,
  VERIFICATION_SELECT,
  badgeText,
  daysUntil,
  formatDate,
  kstYear,
  orchestraName,
  proofText,
  ruleTitle,
  type Orchestra,
  type VerificationRequest,
} from "@/lib/verification";
import { decideVerification, deleteOrchestra, removeVerification, runScheduledJobs, saveOrchestra } from "./actions";

// Admin page sections (English only, for the team): verification requests,
// verified teachers, and the list of well-known orchestras.
const small = "rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm";
const button = "rounded-md bg-zinc-900 px-3 py-1 text-sm font-medium text-white hover:bg-zinc-700";
const card = "divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white";

export async function Verifications({ nameOf }: { nameOf: Map<string, string> }) {
  const supabase = await createClient();
  const [{ data: requests }, { data: orchestras }] = await Promise.all([
    supabase
      .from("verification_requests")
      .select(VERIFICATION_SELECT)
      .in("status", ["pending", "approved"])
      .order("created_at")
      .returns<VerificationRequest[]>(),
    supabase.from("orchestras").select("id, name, city, country").order("name").returns<Orchestra[]>(),
  ]);
  const pending = (requests ?? []).filter((r) => r.status === "pending");
  const approved = (requests ?? []).filter((r) => r.status === "approved").sort((a, b) => (a.expires_at ?? "").localeCompare(b.expires_at ?? ""));
  // Documents are private; links work for an hour.
  const docUrl = new Map<string, string>();
  await Promise.all(
    pending
      .filter((r) => r.document_path)
      .map(async (r) => {
        const { data } = await supabase.storage.from(DOC_BUCKET).createSignedUrl(r.document_path!, 3600);
        if (data) docUrl.set(r.id, data.signedUrl);
      }),
  );
  const today = new Date().toISOString().slice(0, 10);
  const list = orchestras ?? [];

  return (
    <>
      <section id="verification" className="space-y-3">
        <h2 className="text-lg font-semibold">Verification requests ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="text-sm text-zinc-600">Nothing waiting.</p>
        ) : (
          <ul className={card}>
            {pending.map((r) => (
              <li key={r.id} className="space-y-3 p-4 text-sm">
                <div className="space-y-1">
                  <p className="font-medium">
                    {nameOf.get(r.instructor_id) ?? r.instructor_id} · {ruleTitle(r.rule)}
                  </p>
                  <p>{proofText(r.rule, r.proof, list)}</p>
                  {r.rule !== "degree" && r.proof.orchestra_other && (
                    <p className="text-amber-800">
                      &ldquo;{orchestraName(r.proof, list)}&rdquo; is not on the orchestras list: decide whether it counts as well-known.
                    </p>
                  )}
                  <p className="flex flex-wrap gap-3">
                    {r.proof.link && (
                      <a href={r.proof.link} target="_blank" rel="noopener noreferrer" className="underline">
                        Proof link ↗
                      </a>
                    )}
                    {docUrl.get(r.id) && (
                      <a href={docUrl.get(r.id)} target="_blank" rel="noopener noreferrer" className="underline">
                        Proof document ↗ (deleted after you decide)
                      </a>
                    )}
                    {!r.proof.link && !r.document_path && <span className="text-zinc-500">No link or document</span>}
                    <a href={`/teachers/${r.instructor_id}`} target="_blank" className="underline">
                      Portfolio ↗
                    </a>
                  </p>
                  <p className="text-xs text-zinc-500">Sent {formatKst(r.created_at)}</p>
                </div>
                <form action={decideVerification} className="space-y-2 rounded-md bg-zinc-50 p-3">
                  <input type="hidden" name="id" value={r.id} />
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="identity" />
                      Identity checked on
                      <input type="date" name="identity_on" defaultValue={today} max={today} className={small} />
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="child_safety" />
                      Child-safety check completed on (optional)
                      <input type="date" name="child_safety_on" defaultValue={today} max={today} className={small} />
                    </label>
                  </div>
                  <p className="text-xs text-zinc-500">Never write down ID card numbers. Only the date of the check is kept.</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button name="decision" value="approve" className={button}>
                      Approve (badge for 1 year)
                    </button>
                    <input name="reason" maxLength={1000} placeholder="Reason (required to reject; the teacher sees it)" className={`${small} min-w-72 flex-1`} />
                    <button name="decision" value="reject" className="rounded-md border border-red-300 bg-white px-3 py-1 text-sm font-medium text-red-800 hover:bg-red-50">
                      Reject
                    </button>
                  </div>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="verified" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Verified teachers ({approved.length})</h2>
          <form action={runScheduledJobs}>
            <button className="rounded-md border border-zinc-300 bg-white px-3 py-1 text-sm hover:bg-zinc-100" title="Badge reminders, deadline emails and refunds. Normally run hourly by /api/cron.">
              Run scheduled jobs now
            </button>
          </form>
        </div>
        {approved.length === 0 ? (
          <p className="text-sm text-zinc-600">None yet.</p>
        ) : (
          <ul className={card}>
            {approved.map((r) => {
              const expired = daysUntil(r.expires_at!) <= 0;
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                  <span className="min-w-56 flex-1">
                    <span className="font-medium">{nameOf.get(r.instructor_id) ?? r.instructor_id}</span> ·{" "}
                    {badgeText({ verified_year: kstYear(r.approved_at!) })} · {ruleTitle(r.rule)}
                    <span className="block text-xs text-zinc-500">
                      {proofText(r.rule, r.proof, list)} · identity checked {r.identity_checked_on}
                      {r.child_safety_checked_on && ` · child-safety checked ${r.child_safety_checked_on}`} ·{" "}
                      <span className={expired ? "font-semibold text-red-700" : ""}>
                        {expired ? "expired" : "expires"} {formatDate(r.expires_at!, "en")}
                      </span>
                      {r.reminder_sent_at && " · reminder sent"}
                    </span>
                  </span>
                  <form action={removeVerification} className="flex gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <input name="reason" required maxLength={1000} placeholder="Reason (the teacher sees it)" className={small} />
                    <button className="rounded-md border border-red-300 bg-white px-3 py-1 text-sm text-red-800 hover:bg-red-50">Remove badge</button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section id="orchestras" className="space-y-3">
        <h2 className="text-lg font-semibold">Well-known orchestras ({list.length})</h2>
        <p className="text-sm text-zinc-600">Teachers choose from this list when they ask to be verified as a soloist or orchestra member.</p>
        <ul className={card}>
          {list.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-2 p-2 text-sm">
              <form action={saveOrchestra} className="flex flex-1 flex-wrap gap-2">
                <input type="hidden" name="id" value={o.id} />
                <input name="name" defaultValue={o.name} required aria-label="Name" className={`${small} min-w-64 flex-1`} />
                <input name="city" defaultValue={o.city ?? ""} placeholder="City" aria-label="City" className={`${small} w-32`} />
                <input name="country" defaultValue={o.country ?? ""} placeholder="Country" aria-label="Country" className={`${small} w-36`} />
                <button className="rounded-md border border-zinc-300 bg-white px-3 py-1 text-sm hover:bg-zinc-100">Save</button>
              </form>
              <form action={deleteOrchestra}>
                <input type="hidden" name="id" value={o.id} />
                <button className="px-2 py-1 text-sm text-red-700 hover:underline">Delete</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={saveOrchestra} className="flex flex-wrap gap-2 text-sm">
          <input name="name" required placeholder="Orchestra name" aria-label="New orchestra name" className={`${small} min-w-64 flex-1`} />
          <input name="city" placeholder="City" aria-label="New orchestra city" className={`${small} w-32`} />
          <input name="country" placeholder="Country" aria-label="New orchestra country" className={`${small} w-36`} />
          <button className={button}>Add orchestra</button>
        </form>
      </section>
    </>
  );
}
