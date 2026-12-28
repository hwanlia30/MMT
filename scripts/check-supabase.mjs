// Checks that the Supabase project in .env.local is set up: every table can
// be read without "permission denied", the app's read-only functions work,
// buckets exist, and a signed-in person can make the writes the app makes.
//
//   npm run check:supabase                       # signed out + secret key checks
//   npm run check:supabase -- you@example.com 'your-password'   # also as that user
//
// Read-only apart from writes that put back the same value (or add and then
// remove a test row). Row level security hiding rows is fine; only real
// permission errors fail.
import { readFileSync, readdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = { ...readEnv(".env.local"), ...process.env };
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const publishable = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = env.SUPABASE_SECRET_KEY;
const [email, password] = process.argv.slice(2);
if (!url || !publishable) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local first.");
  process.exit(1);
}
console.log(`Project: ${url}\n`);

// Every table the migrations create.
const tables = [
  ...new Set(
    readdirSync("supabase/migrations")
      .filter((f) => f.endsWith(".sql"))
      .flatMap((f) => [...readFileSync(`supabase/migrations/${f}`, "utf8").matchAll(/create table public\.([a-z_]+)/g)].map((m) => m[1])),
  ),
].sort();

let failures = 0;
const denied = (e) => e && (e.code === "42501" || /permission denied/i.test(e.message ?? ""));
function report(label, error, { allowDenied = false } = {}) {
  if (!error) return console.log(`  ok    ${label}`);
  if (allowDenied && denied(error)) return console.log(`  ok    ${label} (blocked, as it should be)`);
  // A missing table or function means the migrations haven't all been pushed.
  failures++;
  console.log(`  FAIL  ${label}: ${error.code ?? ""} ${error.message}`);
}

async function readAll(client, who, { allowDenied = [] } = {}) {
  console.log(`Reading every table ${who}:`);
  for (const t of tables) {
    const { error } = await client.from(t).select("*").limit(1);
    report(t, error, { allowDenied: allowDenied.includes(t) });
  }
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };

// 1. Signed out. Some tables are meant to be closed to visitors.
const anon = createClient(url, publishable, opts);
// Teachers' prices, links and busy dates are for signed-in people only.
await readAll(anon, "signed out", {
  allowDenied: ["translations", "verification_requests", "teacher_prices", "teacher_links", "instructor_busy_dates", "teacher_contacts", "conversations", "messages", "user_blocks", "guardian_links", "token_orders"],
});
console.log("Functions signed out:");
report("teacher_badges()", (await anon.rpc("teacher_badges")).error);

// 2. With the secret key (server only): everything, plus storage buckets.
if (secret) {
  const admin = createClient(url, secret, opts);
  await readAll(admin, "with the secret key");
  console.log("Storage buckets:");
  const { data: buckets, error } = await admin.storage.listBuckets();
  report("list buckets", error);
  for (const b of ["performances", "scores", "demos", "library", "verification-docs", "chat"]) {
    report(`bucket ${b}`, buckets?.some((x) => x.id === b) ? null : { message: "missing" });
  }
} else {
  console.log("\n(SUPABASE_SECRET_KEY not set: skipping the secret-key checks.)");
}

// 3. Signed in as a real account: reads, functions and the app's own writes.
if (email && password) {
  const user = createClient(url, publishable, opts);
  const { data: auth, error } = await user.auth.signInWithPassword({ email, password });
  if (error) {
    failures++;
    console.log(`\nFAIL  sign in as ${email}: ${error.message}`);
  } else {
    const me = auth.user.id;
    const { data: profile } = await user.from("profiles").select("role, display_name, country").eq("id", me).single();
    const role = profile?.role ?? "unknown";
    console.log(`\nSigned in as ${email} (${role}).`);
    await readAll(user, "signed in", { allowDenied: ["translations"] });
    console.log("Functions signed in:");
    for (const f of ["credit_balance", "instructor_ratings", "teacher_summaries", "teacher_badges", "list_matches", "is_admin", "unread_message_count", "list_conversations", "my_children", "claim_guardian_links", "parent_offsite_requests", "offsite_students"]) {
      report(`${f}()`, (await user.rpc(f)).error);
    }
    report("teacher_accepts_offsite()", (await user.rpc("teacher_accepts_offsite", { p_instructor_id: me })).error);
    report("offsite_contact()", (await user.rpc("offsite_contact", { p_instructor_id: me })).error);
    if (role === "instructor") report("verification_readiness()", (await user.rpc("verification_readiness")).error);
    if (role === "admin") report("admin_list_users()", (await user.rpc("admin_list_users")).error);

    console.log("Writes signed in (each puts things back):");
    report(
      "profiles: update own name and country",
      (await user.from("profiles").update({ display_name: profile.display_name, country: profile.country }).eq("id", me)).error,
    );
    if (role === "instructor") {
      const today = new Date().toISOString().slice(0, 10);
      const ins = await user.from("instructor_busy_dates").insert({ starts_on: today, ends_on: today, note: "check-supabase test" }).select("id").single();
      report("instructor_busy_dates: add", ins.error);
      if (ins.data) report("instructor_busy_dates: remove", (await user.from("instructor_busy_dates").delete().eq("id", ins.data.id)).error);
      const link = await user
        .from("teacher_links")
        .insert({ title: "check-supabase test", url: "https://example.com/test", rights_confirmed: true })
        .select("id")
        .single();
      report("teacher_links: add", link.error);
      if (link.data) report("teacher_links: remove", (await user.from("teacher_links").delete().eq("id", link.data.id)).error);
      const { data: contact } = await user.from("teacher_contacts").select("*").eq("instructor_id", me).maybeSingle();
      report(
        "teacher_contacts: save",
        (await user.from("teacher_contacts").upsert(contact ?? { instructor_id: me, accepts_offsite: false })).error,
      );
    }
    if (role === "admin") {
      const { data: o } = await user.from("orchestras").select("id, name").limit(1).single();
      if (o) report("orchestras: edit", (await user.from("orchestras").update({ name: o.name }).eq("id", o.id)).error);
    }
    if (role === "student") {
      report("student cannot set prices", (await user.from("teacher_prices").insert({ instructor_id: me, price_5: 15000, price_10: 29000, price_15: 40000 })).error ?? { message: "allowed!" }, { allowDenied: true });
    }
  }
} else {
  console.log("\n(Add an email and password to also check as a signed-in person.)");
}

console.log(failures ? `\n${failures} problem(s). See FAIL lines above.` : "\nAll checks passed.");
process.exitCode = failures ? 1 : 0;

function readEnv(file) {
  try {
    return Object.fromEntries(
      readFileSync(file, "utf8")
        .split("\n")
        .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*?)"?\s*$/))
        .filter(Boolean)
        .map((m) => [m[1], m[2]]),
    );
  } catch {
    return {};
  }
}
