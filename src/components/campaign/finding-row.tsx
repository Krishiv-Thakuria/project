import Link from "next/link";
import { RelativeTime } from "@/components/ui/relative-time";
import { FindingStatusChip, SimTag } from "@/components/ui/status";
import type { FindingListItem } from "@/domain/memory/findings";
import { getProvider } from "@/integration/providers/registry";
import { findingId, taskId } from "@/lib/format";

export function FindingRow({ finding, basePath, compact = false }: { finding: FindingListItem; basePath: string; compact?: boolean }) {
  const provider = finding.provider ? (getProvider(finding.provider)?.displayName ?? finding.provider) : null;
  return (
    <li className="py-3" data-testid="finding-row">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="meta">{findingId(finding.number)}</span>
        <FindingStatusChip status={finding.status} short />
        {finding.isSimulated ? <SimTag /> : null}
      </div>
      <h3 className="mt-1 text-[15px] font-medium leading-snug">
        <Link href={`${basePath}/findings/${finding.number}`} className="decoration-line-strong underline-offset-[3px] hover:underline">
          {finding.title}
        </Link>
      </h3>
      {compact ? null : <p className="mt-1 line-clamp-2 text-[13.5px] leading-snug text-ink-soft">{finding.summary}</p>}
      <p className="meta mt-1">
        {finding.author?.username ? (
          <Link href={`/u/${finding.author.username}`} className="link-quiet">
            {finding.author.username}
          </Link>
        ) : (
          <span>{finding.author?.name ?? "anonymous contributor"}</span>
        )}
        {provider ? <span> via {provider}</span> : null}
        <span className="mx-1.5 text-line-strong">·</span>
        <span className={finding.corroborations > 0 ? "text-good" : ""}>{finding.corroborations} corroborating</span>
        {finding.refutations > 0 ? (
          <>
            <span className="mx-1.5 text-line-strong">·</span>
            <span className="text-bad">{finding.refutations} refuting</span>
          </>
        ) : null}
        <span className="mx-1.5 text-line-strong">·</span>
        <span>{finding.evidenceCount} evidence</span>
        {finding.taskNumber ? (
          <>
            <span className="mx-1.5 text-line-strong">·</span>
            <Link href={`${basePath}/tasks/${finding.taskNumber}`} className="link-quiet">
              {taskId(finding.taskNumber)}
            </Link>
          </>
        ) : null}
        {finding.buildsOn.length > 0 ? (
          <>
            <span className="mx-1.5 text-line-strong">·</span>
            <span>builds on {finding.buildsOn.map((number) => findingId(number)).join(", ")}</span>
          </>
        ) : null}
        <span className="mx-1.5 text-line-strong">·</span>
        <RelativeTime date={finding.createdAt} />
      </p>
    </li>
  );
}
