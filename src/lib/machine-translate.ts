// Machine translation of what people write (critique comments and summaries,
// teacher profile text) with the DeepL API free tier.
//
// - DEEPL_API_KEY in .env.local turns it on. Without it, or if DeepL fails,
//   the original text is shown and nothing breaks.
// - Each text is translated once per language: results are stored in the
//   translations table (needs SUPABASE_SECRET_KEY; without it, texts are
//   translated on every view).
// - A glossary keeps string-playing terms consistent.
import { createHash } from "node:crypto";
import type { Locale } from "@/lib/i18n/config";
import { createAdminClient } from "@/lib/supabase/admin";

const KEY = process.env.DEEPL_API_KEY ?? "";
// Free keys end in ":fx" and use the free endpoint. DEEPL_API_URL is for testing.
const API = process.env.DEEPL_API_URL || (KEY.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com");

export const GLOSSARY: Record<"en-ko" | "ko-en", [string, string][]> = {
  "en-ko": [
    ["bowing", "보잉"],
    ["fingering", "운지법"],
    ["intonation", "음정"],
    ["phrasing", "프레이징"],
    ["vibrato", "비브라토"],
    ["shifting", "포지션 이동"],
  ],
  "ko-en": [
    ["보잉", "bowing"],
    ["운지법", "fingering"],
    ["운지", "fingering"],
    ["음정", "intonation"],
    ["프레이징", "phrasing"],
    ["비브라토", "vibrato"],
    ["포지션 이동", "shifting"],
  ],
};
const GLOSSARY_VERSION = "v1"; // bump after changing GLOSSARY, so DeepL gets the new list

/** Korean if the text has any Hangul, else English. */
export const detectLanguage = (text: string): Locale => (/[\u3131-\u318e\uac00-\ud7a3]/.test(text) ? "ko" : "en");

const hashOf = (target: Locale, text: string) => createHash("sha256").update(`${target}\n${text}`).digest("hex");

async function deepl(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `DeepL-Auth-Key ${KEY}`, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`DeepL ${res.status}`);
  return res.json();
}

// The glossary id per language pair, found or created once per server.
const glossaries = new Map<string, Promise<string | null>>();
function glossaryId(pair: "en-ko" | "ko-en") {
  if (!glossaries.has(pair)) {
    glossaries.set(
      pair,
      (async () => {
        const name = `virtuosoconnect-${pair}-${GLOSSARY_VERSION}`;
        const [source, target] = pair.split("-");
        const list = (await deepl("/v2/glossaries")) as { glossaries: { glossary_id: string; name: string }[] };
        const found = list.glossaries.find((g) => g.name === name);
        if (found) return found.glossary_id;
        const created = (await deepl("/v2/glossaries", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            source_lang: source,
            target_lang: target,
            entries: GLOSSARY[pair].map(([a, b]) => `${a}\t${b}`).join("\n"),
            entries_format: "tsv",
          }),
        })) as { glossary_id: string };
        return created.glossary_id;
      })().catch(() => null), // no glossary: translate without it
    );
  }
  return glossaries.get(pair)!;
}

async function callDeepl(texts: string[], source: Locale, target: Locale) {
  const glossary = await glossaryId(`${source}-${target}` as "en-ko" | "ko-en");
  const body = (await deepl("/v2/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: texts,
      source_lang: source.toUpperCase(),
      target_lang: target === "en" ? "EN-US" : "KO",
      ...(glossary ? { glossary_id: glossary } : {}),
    }),
  })) as { translations: { text: string }[] };
  return body.translations.map((x) => x.text);
}

/**
 * Translations into `target` for the texts not already in that language,
 * as a map from original to translated text. Texts that can't be translated
 * are left out, so callers show the original.
 */
export async function translateTexts(texts: (string | null | undefined)[], target: Locale): Promise<Record<string, string>> {
  const todo = [...new Set(texts.map((x) => x?.trim() ? x : null).filter((x): x is string => !!x))].filter(
    (x) => detectLanguage(x) !== target,
  );
  if (!KEY || todo.length === 0) return {};
  const out: Record<string, string> = {};
  const admin = createAdminClient();
  const hashes = new Map(todo.map((x) => [hashOf(target, x), x]));

  if (admin) {
    const { data } = await admin.from("translations").select("hash, translated").in("hash", [...hashes.keys()]);
    for (const row of data ?? []) out[hashes.get(row.hash)!] = row.translated;
  }

  const missing = todo.filter((x) => !(x in out));
  for (const source of ["en", "ko"] as const) {
    const batch = missing.filter((x) => detectLanguage(x) === source);
    if (batch.length === 0) continue;
    try {
      const done = await callDeepl(batch, source, target);
      const rows = batch.map((x, i) => ({ hash: hashOf(target, x), source_lang: source, target_lang: target, translated: done[i] }));
      batch.forEach((x, i) => (out[x] = done[i]));
      if (admin) await admin.from("translations").upsert(rows, { onConflict: "hash", ignoreDuplicates: true });
    } catch {
      // DeepL unavailable or over quota: show the originals.
    }
  }
  return out;
}
