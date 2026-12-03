import { runSweep } from "@/domain/maintenance/sweep";
import { getEnv } from "@/lib/env";
import { safeEqual } from "@/lib/hash";

/**
 * Maintenance endpoint for a scheduler:
 *   POST /api/internal/sweep   Authorization: Bearer $CRON_SECRET
 * Disabled (404) when CRON_SECRET is not configured.
 */
export async function POST(request: Request): Promise<Response> {
  const header = request.headers.get("authorization") ?? "";
  const secret = getEnv().cronSecret;
  if (!secret) return new Response("Not found", { status: 404 });
  const presented = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!presented || !safeEqual(presented, secret)) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await runSweep(), { headers: { "cache-control": "no-store" } });
}
