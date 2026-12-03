import { canViewCampaign } from "@/auth/policies";
import { getViewer } from "@/auth/session";
import { latestEventId, listCampaignEventsAfter, onCampaignActivity } from "@/domain/activity/events";
import { findCampaignById } from "@/domain/campaigns/campaigns";
import { isUuid } from "@/lib/params";

/**
 * Live activity stream for one campaign (Server-Sent Events).
 *
 * Events are read from the persistent activity log by cursor, so nothing is
 * lost across reconnects: the browser resends `Last-Event-ID` and the stream
 * resumes from there. An in-process signal wakes the loop immediately when
 * this server instance records an event; polling covers other instances.
 */
const POLL_MS = 2000;
const PING_MS = 15_000;
const MAX_STREAM_MS = 4 * 60_000;

export async function GET(request: Request, context: RouteContext<"/api/campaigns/[id]/events">): Promise<Response> {
  const lastEventId = request.headers.get("last-event-id");
  const { id } = await context.params;
  if (!isUuid(id)) return new Response("Not found", { status: 404 });

  const [campaign, viewer] = await Promise.all([findCampaignById(id), getViewer()]);
  if (!campaign || campaign.status === "draft" || !canViewCampaign(viewer, campaign)) {
    return new Response("Not found", { status: 404 });
  }

  const requested = lastEventId ?? new URL(request.url).searchParams.get("after");
  let cursor = requested && /^\d{1,15}$/.test(requested) ? Number(requested) : await latestEventId(id);

  const encoder = new TextEncoder();
  let closed = false;
  let wake: (() => void) | null = null;
  let unsubscribe: () => void = () => undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const close = () => {
        if (closed) return;
        closed = true;
        unsubscribe();
        wake?.();
        try {
          controller.close();
        } catch {
          // Already closed by the client.
        }
      };
      const send = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          close();
        }
      };
      unsubscribe = onCampaignActivity(id, () => wake?.());
      request.signal.addEventListener("abort", close);

      void (async () => {
        send("retry: 3000\n\n");
        const deadline = performance.now() + MAX_STREAM_MS;
        let lastSend = performance.now();
        while (!closed && performance.now() < deadline) {
          const events = await listCampaignEventsAfter(id, cursor, 100);
          for (const event of events) {
            cursor = event.id;
            send(`id: ${event.id}\nevent: activity\ndata: ${JSON.stringify(event)}\n\n`);
          }
          if (events.length > 0) lastSend = performance.now();
          else if (performance.now() - lastSend > PING_MS) {
            send(": ping\n\n");
            lastSend = performance.now();
          }
          if (events.length < 100 && !closed) {
            await new Promise<void>((resolve) => {
              const timer = setTimeout(resolve, POLL_MS);
              wake = () => {
                clearTimeout(timer);
                resolve();
              };
            });
            wake = null;
          }
        }
        close();
      })().catch(() => close());
    },
    cancel() {
      closed = true;
      unsubscribe();
      wake?.();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
