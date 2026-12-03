import { ogCard, OG_SIZE } from "@/components/og/card";
import { brand } from "@/config/brand";
import { getCampaignDetail } from "@/domain/campaigns/campaigns";
import { formatResearchTime, pluralize, questionId } from "@/lib/format";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "An open research question";

export default async function Image({ params }: { params: Promise<{ number: string; slug: string }> }) {
  const { number } = await params;
  const campaign = /^\d{1,9}$/.test(number) ? await getCampaignDetail(Number(number), null) : null;
  if (!campaign || (campaign.status !== "published" && campaign.status !== "archived")) {
    return ogCard({ label: brand.name, title: brand.headline, footer: [brand.tagline] });
  }
  return ogCard({
    label: `${questionId(campaign.number)} · ${campaign.category.name}`,
    title: campaign.title,
    footer: [
      pluralize(campaign.stats.upvotes, "upvote"),
      pluralize(campaign.stats.contributors, "contributor"),
      `${formatResearchTime(campaign.stats.recordedSeconds)} of research`,
    ],
    simulated: campaign.stats.includesSimulated,
  });
}
