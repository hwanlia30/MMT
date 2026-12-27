// Lists interface strings passed to t("...") that have no Korean entry in
// src/lib/i18n/ko.ts. Run with: npm run i18n:check
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(name)) files.push(p);
  }
})("src");

const dict = readFileSync("src/lib/i18n/ko.ts", "utf8");
const known = new Set([...dict.matchAll(/^ {2}("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1])));

const missing = new Map();
for (const file of files) {
  if (file.endsWith("ko.ts")) continue;
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/\bt\(\s*("(?:[^"\\]|\\.)*")/g)) {
    const key = JSON.parse(m[1]);
    if (!known.has(key)) missing.set(key, file);
  }
}
for (const [key, file] of missing) console.log(`${file}: ${JSON.stringify(key)}`);
console.log(missing.size ? `\n${missing.size} string(s) without Korean.` : "Every t(\"...\") string has Korean.");
process.exitCode = missing.size ? 1 : 0;
