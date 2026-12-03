import Link from "next/link";
import { Chip, SimTag } from "@/components/ui/status";
import { BREAKTHROUGH_STATUS_LABELS, type BreakthroughListItem } from "@/domain/breakthroughs/breakthroughs";
import { formatDate, pluralize, questionId } from "@/lib/format";

export function BreakthroughStatus({ status }: { status: BreakthroughListItem["status"] }) {
  const tone = status === "published" ? "good" : status === "disputed" ? "caution" : status === "retracted" ? "bad" : "neutral";
  return <Chip tone={tone}>{BREAKTHROUGH_STATUS_LABELS[status]}</Chip>;
}

export function BreakthroughRow({ item }: { item: BreakthroughListItem }) {
  return (
    <li className="py-4" data-testid="breakthrough-row">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <BreakthroughStatus status={item.status} />
        {item.isSimulated ? <SimTag /> : null}
        <span className="meta">{item.publishedAt ? formatDate(item.publishedAt) : "not published"}</span>
        <Link href={`/c/${item.campaign.categorySlug}`} className="meta link-quiet">
          {item.campaign.categoryName}
        </Link>
      </div>
      <h2 className="mt-1 text-[18px] font-semibold leading-snug tracking-[-0.01em]">
        <Link href={`/breakthroughs/${item.slug}`} className="hover:underline">
          {item.headline}
        </Link>
      </h2>
      <p className="mt-1 line-clamp-3 max-w-2xl text-[14px] leading-relaxed text-ink-soft">{item.explanation}</p>
      <p className="meta mt-1.5">
        {questionId(item.campaign.number)} {item.campaign.title} · {pluralize(item.findingCount, "supporting finding")} ·{" "}
        {pluralize(item.contributorCount, "contributor")} credited
      </p>
    </li>
  );
}
