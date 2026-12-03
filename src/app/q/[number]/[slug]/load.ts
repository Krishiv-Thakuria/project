import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/auth/session";
import { getCampaignDetail } from "@/domain/campaigns/campaigns";
import { campaignPath } from "@/lib/format";
import { positiveInt } from "@/lib/params";

/**
 * Load a campaign for the current viewer. Deduplicated per request, so the
 * layout and the page share one query. Unknown or hidden campaigns are a 404;
 * a stale slug redirects to the canonical URL.
 */
export const loadCampaign = cache(async (numberParam: string, slugParam: string, subPath = "") => {
  const viewer = await getViewer();
  const number = positiveInt(numberParam);
  if (!number) notFound();
  const campaign = await getCampaignDetail(number, viewer);
  if (!campaign) notFound();
  const basePath = campaignPath(campaign);
  if (campaign.slug !== slugParam) redirect(`${basePath}${subPath}`);
  return { campaign, viewer, basePath };
});
