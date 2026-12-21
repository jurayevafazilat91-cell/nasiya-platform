import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { runDailyJob } from "@/server/services/notifications";

// Daily notifications and reminders (PRD H-1, H-4), called by a scheduler with
// "Authorization: Bearer <CRON_SECRET>". Without CRON_SECRET the endpoint does not exist.
const digest = (s: string) => createHash("sha256").update(s).digest();

export async function POST(request: Request) {
  if (!env.CRON_SECRET) return new Response("Not found", { status: 404 });
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  // Hashes have equal length, so the comparison is constant-time whatever was sent.
  if (!timingSafeEqual(digest(given), digest(env.CRON_SECRET))) return new Response("Unauthorized", { status: 401 });
  const totals = await runDailyJob();
  return Response.json(totals);
}
