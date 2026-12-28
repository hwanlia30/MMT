"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { inviteGuardian } from "@/lib/notify";
import { isCountry } from "@/lib/currency";
import { getT } from "@/lib/i18n/server";
import { COOKIE_MAX_AGE, COUNTRY_COOKIE } from "@/lib/i18n/config";
import { PRICE_TIERS, priceProblem } from "@/lib/pricing";
import { CRITIQUE_LANGUAGES, MAX_EDUCATION, safeLink } from "@/lib/profile";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

// Users edit only these columns of their own profile (the database grants no others).
export async function updateProfile(formData: FormData) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return;
  const role = String(formData.get("role"));
  const country = String(formData.get("country") ?? "");
  const patch: Record<string, unknown> = {
    display_name: String(formData.get("display_name") ?? "").trim() || null,
    country: isCountry(country) ? country : null,
  };
  // Also remember it in the browser (used before sign-in and as a fallback).
  if (isCountry(country)) (await cookies()).set(COUNTRY_COOKIE, country, { path: "/", maxAge: COOKIE_MAX_AGE, sameSite: "lax" });
  if (role === "instructor") {
    patch.instrument_ids = formData.getAll("instrument_ids").map(Number).filter(Number.isInteger);
    patch.background = String(formData.get("background") ?? "").trim() || null;
    patch.sample_critique = String(formData.get("sample_critique") ?? "").trim() || null;
    const schools = formData.getAll("edu_school").map((v) => String(v).trim());
    const degrees = formData.getAll("edu_degree").map((v) => String(v).trim());
    patch.education = schools
      .map((school, i) => ({ school: school.slice(0, 120), degree: (degrees[i] ?? "").slice(0, 120) }))
      .filter((e) => e.school)
      .slice(0, MAX_EDUCATION);
    const years = String(formData.get("teaching_years") ?? "").trim();
    patch.teaching_years = years === "" ? null : Math.min(80, Math.max(0, Math.round(Number(years)) || 0));
    patch.ensembles = String(formData.get("ensembles") ?? "").trim().slice(0, 1000) || null;
    const known = new Set(CRITIQUE_LANGUAGES.map(([c]) => c));
    patch.languages = formData.getAll("languages").map(String).filter((c) => known.has(c));
  }
  if (role === "student") patch.musician_type = String(formData.get("musician_type") ?? "") || null;
  const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
  if (error) throw new Error(error.message);
  revalidatePath("/account");
}

// A teacher's three prices (the database checks the ranges again).
export async function savePrices(formData: FormData) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect("/login");
  const row: Record<string, number | string> = { instructor_id: userId, updated_at: new Date().toISOString() };
  const tr = await getT();
  for (const t of PRICE_TIERS) {
    const won = Number(formData.get(t.field));
    const problem = priceProblem(won, t.minutes);
    if (problem) redirect(`/account?error=${encodeURIComponent(tr("Up to {n} minutes: {problem}", { n: t.minutes, problem: priceProblem(won, t.minutes, tr)! }))}`);
    row[t.field] = won;
  }
  const { error } = await supabase.from("teacher_prices").upsert(row, { onConflict: "instructor_id" });
  if (error) redirect(`/account?error=${encodeURIComponent("Could not save your prices. Only teachers can set prices.")}`);
  revalidatePath("/account");
  redirect(`/account?message=${encodeURIComponent("Prices saved.")}`);
}

// A link to more of the teacher's performances. They must confirm the rights.
export async function addPerformanceLink(formData: FormData) {
  const back = (kind: string, text: string): never => redirect(`/account?${kind}=${encodeURIComponent(text)}#links`);
  const title = String(formData.get("title") ?? "").trim();
  const url = safeLink(String(formData.get("url") ?? ""));
  if (!title) back("error", "Give the link a title, e.g. the piece and where you played it.");
  if (!url) back("error", "Use a full link starting with https://");
  if (formData.get("rights") !== "on") back("error", "Tick the box to confirm these are your own performances or that you may share them.");
  const supabase = await createClient();
  const { error } = await supabase.from("teacher_links").insert({ title: title.slice(0, 120), url, rights_confirmed: true });
  if (error) back("error", "Could not add the link (at most 10 links, teachers only).");
  revalidatePath("/account");
  back("message", "Link added.");
}

export async function removePerformanceLink(formData: FormData) {
  const supabase = await createClient();
  await supabase.from("teacher_links").delete().eq("id", String(formData.get("id")));
  revalidatePath("/account");
  redirect("/account?message=Link%20removed.#links");
}

// A teacher asks to be verified. The database checks the rule, the proof, the
// requirements (a performance video and a sample critique) and that only
// teachers can ask; admins decide on the admin page.
export async function requestVerification(formData: FormData) {
  const back = (kind: string, text: string): never => redirect(`/account?${kind}=${encodeURIComponent(text)}#verification`);
  const rule = String(formData.get("rule") ?? "");
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const orchestra = get("orchestra");
  const proof =
    rule === "degree"
      ? { school: get("school"), degree: get("degree"), year: get("year") }
      : {
          orchestra_id: orchestra && orchestra !== "other" ? orchestra : "",
          orchestra_other: orchestra === "other" ? get("orchestra_other") : "",
          date: get("date"),
          position: get("position"),
          link: get("link"),
        };
  const document = get("document_path") || null;
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_verification", { p_rule: rule, p_proof: proof, p_document_path: document });
  if (error) {
    // The database's messages are written for people; anything else is generic.
    back("error", error.code === "P0001" ? error.message : "Could not send your request. Please try again.");
  }
  revalidatePath("/account");
  back("message", "Request sent. We'll check it and show the result here.");
}

// Whether the teacher takes students outside the app, and the contact to
// share with them. Stored where only the teacher can read it; a student sees
// it only after choosing "Continue outside the app" with this teacher.
export async function saveOffsite(formData: FormData) {
  const back = (kind: string, text: string): never => redirect(`/account?${kind}=${encodeURIComponent(text)}#offsite`);
  const accepts = formData.get("accepts") === "on";
  const kind = String(formData.get("kind") ?? "");
  const value = String(formData.get("value") ?? "").trim().slice(0, 200);
  if (accepts && (!["kakao", "email", "phone"].includes(kind) || !value)) back("error", "Choose how students can reach you and enter it.");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect("/login");
  const { error } = await supabase.from("teacher_contacts").upsert({
    instructor_id: userId,
    accepts_offsite: accepts,
    contact_kind: value ? kind : null,
    contact_value: value || null,
    updated_at: new Date().toISOString(),
  });
  if (error) back("error", "Could not save. Only teachers can set this.");
  revalidatePath("/account");
  back("message", "Saved.");
}

// A student under 18 names a parent or guardian, who gets an invitation to
// create a linked parent account. Saying you're under 18 can only be undone
// by an admin.
export async function setGuardian(formData: FormData) {
  const back = (kind: string, text: string): never => redirect(`/account?${kind}=${encodeURIComponent(text)}#guardian`);
  const email = String(formData.get("guardian_email") ?? "").trim().toLowerCase();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_guardian_email", { p_email: email });
  if (error) back("error", error.message);
  const { profile } = await getCurrentUser();
  after(() => inviteGuardian(email, profile?.display_name ?? ""));
  revalidatePath("/account");
  back("message", "Invitation sent.");
}
