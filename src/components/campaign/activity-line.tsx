import Link from "next/link";
import { Fragment } from "react";
import type { ActivityEventView } from "@/domain/activity/events";

const REFERENCE = /\b([FT])-(\d{1,7})\b/g;

/** Turn "F-12" and "T-3" inside a summary into links to that record. */
function withReferences(text: string, basePath: string | undefined) {
  if (!basePath) return text;
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  for (const match of text.matchAll(REFERENCE)) {
    const start = match.index;
    if (start > cursor) nodes.push(text.slice(cursor, start));
    const section = match[1] === "F" ? "findings" : "tasks";
    nodes.push(
      <Link key={start} href={`${basePath}/${section}/${match[2]}`} className="font-mono text-[0.92em] text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink">
        {match[0]}
      </Link>,
    );
    cursor = start + match[0].length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes.map((node, index) => <Fragment key={index}>{node}</Fragment>);
}

/**
 * The sentence for one activity event: who did it, then what happened.
 * Has no hooks, so it renders identically on the server and in the live feed.
 */
export function ActivityText({ event, basePath }: { event: ActivityEventView; basePath?: string }) {
  const { anonymous, summary } = event;
  // These are written as complete sentences about the record, not about a person.
  const impersonal = ["finding_status_changed", "lease_expired", "goal_reached", "breakthrough_published", "breakthrough_updated"].includes(event.type);
  const actor = impersonal ? null : event.actor;
  if (actor) {
    return (
      <>
        {actor.username ? (
          <Link href={`/u/${actor.username}`} className="font-medium text-ink hover:underline">
            {actor.username}
          </Link>
        ) : (
          <span className="font-medium text-ink">{actor.name}</span>
        )}{" "}
        {withReferences(summary, basePath)}
      </>
    );
  }
  if (anonymous && !impersonal) {
    return (
      <>
        <span className="text-ink">An anonymous contributor</span> {withReferences(summary, basePath)}
      </>
    );
  }
  // System events are written as full sentences.
  return <>{withReferences(summary.charAt(0).toUpperCase() + summary.slice(1), basePath)}</>;
}
