import { timingSafeEqual } from "node:crypto";
import { runJobs } from "@/lib/jobs";

// Call hourly with "Authorization: Bearer <CRON_SECRET>" (Vercel Cron sends
// this header itself). Locally: npm run cron
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  return Response.json(await runJobs());
}
