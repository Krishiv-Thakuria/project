import { findCampaignByNumber } from "@/domain/campaigns/campaigns";
import { campaignPath } from "@/lib/format";
import { positiveInt } from "@/lib/params";

/** Short link: /q/42 redirects to the canonical URL, or returns a real 404. */
export async function GET(request: Request, context: RouteContext<"/q/[number]">): Promise<Response> {
  const url = new URL(request.url);
  const { number: raw } = await context.params;
  const number = positiveInt(raw);
  const campaign = number ? await findCampaignByNumber(number) : null;
  if (!campaign || campaign.status === "draft" || campaign.status === "removed" || !campaign.slug) {
    return new Response(
      `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Question not found</title><body style="font-family:system-ui;background:#F8F7F2;color:#20201E;padding:3rem"><h1 style="font-size:1.25rem">Question not found</h1><p>There is no question with that number. <a href="/" style="color:#B4481C">Back to all questions</a></p>`,
      { status: 404, headers: { "content-type": "text/html; charset=utf-8" } },
    );
  }
  return Response.redirect(new URL(campaignPath(campaign), url.origin), 308);
}
