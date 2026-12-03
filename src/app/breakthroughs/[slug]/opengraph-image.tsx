import { ogCard, OG_SIZE } from "@/components/og/card";
import { brand } from "@/config/brand";
import { BREAKTHROUGH_STATUS_LABELS, getBreakthrough } from "@/domain/breakthroughs/breakthroughs";
import { pluralize, questionId } from "@/lib/format";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A published breakthrough";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const item = await getBreakthrough(slug, null);
  if (!item) return ogCard({ label: brand.name, title: brand.headline, footer: [brand.tagline] });
  return ogCard({
    label: BREAKTHROUGH_STATUS_LABELS[item.status],
    title: item.headline,
    footer: [questionId(item.campaign.number), pluralize(item.findingCount, "verified finding"), pluralize(item.contributorCount, "contributor")],
    simulated: item.isSimulated,
  });
}
