// Runs the scheduled jobs once against the local app: npm run cron
// Reads CRON_SECRET from .env.local.
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
const secret = process.env.CRON_SECRET || env.CRON_SECRET;
if (!secret) {
  console.error("Set CRON_SECRET in .env.local first (any long random text).");
  process.exit(1);
}
const res = await fetch(`${process.env.SITE_URL || env.SITE_URL || "http://localhost:3000"}/api/cron`, {
  headers: { Authorization: `Bearer ${secret}` },
});
console.log(res.status, await res.text());
