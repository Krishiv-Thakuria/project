"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/ui/empty";
import { RelativeTime } from "@/components/ui/relative-time";
import { SimTag } from "@/components/ui/status";
import type { ActivityEventView } from "@/domain/activity/events";
import { ActivityText } from "./activity-line";

type LiveState = { events: ActivityEventView[]; status: "connecting" | "live" | "reconnecting" };

const LiveContext = createContext<LiveState>({ events: [], status: "connecting" });

/**
 * Holds one live connection per campaign page. New events are pushed into
 * context for the activity feeds, and the server-rendered numbers on the page
 * are refreshed (throttled) so counts stay current without a reload.
 */
export function LiveActivityProvider({
  campaignId,
  cursor,
  children,
}: {
  campaignId: string;
  /** Id of the newest event the server had already rendered. */
  cursor: number;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [state, setState] = useState<LiveState>({ events: [], status: "connecting" });
  const refreshTimer = useRef<number | null>(null);

  useEffect(() => {
    const source = new EventSource(`/api/campaigns/${campaignId}/events?after=${cursor}`);
    source.onopen = () => setState((current) => ({ ...current, status: "live" }));
    source.onerror = () => setState((current) => ({ ...current, status: "reconnecting" }));
    source.addEventListener("activity", (message) => {
      let event: ActivityEventView;
      try {
        event = JSON.parse((message as MessageEvent<string>).data) as ActivityEventView;
      } catch {
        return;
      }
      setState((current) =>
        current.events.some((existing) => existing.id === event.id)
          ? current
          : { status: "live", events: [event, ...current.events].slice(0, 200) },
      );
      if (refreshTimer.current === null) {
        refreshTimer.current = window.setTimeout(() => {
          refreshTimer.current = null;
          router.refresh();
        }, 2500);
      }
    });
    return () => {
      source.close();
      if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
      refreshTimer.current = null;
    };
    // The cursor only matters for the first connection; reconnects resume by Last-Event-ID.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId, router]);

  return <LiveContext.Provider value={state}>{children}</LiveContext.Provider>;
}

const FAMILY: Record<string, string> = {
  finding_submitted: "bg-accent",
  hypothesis_proposed: "bg-accent/50",
  evidence_added: "bg-accent/50",
  summary_published: "bg-accent/50",
  verification_completed: "bg-good",
  finding_status_changed: "bg-good",
  breakthrough_published: "bg-good",
  breakthrough_updated: "bg-good",
  goal_reached: "bg-good",
  task_created: "bg-note",
  task_proposed: "bg-note/50",
  task_claimed: "bg-note",
  task_submitted: "bg-note",
  task_reviewed: "bg-note",
  task_failed: "bg-caution",
  lease_expired: "bg-caution",
  failed_attempt_recorded: "bg-caution",
};

export function LiveBadge() {
  const { status } = useContext(LiveContext);
  return (
    <span className="meta inline-flex items-center gap-1.5" data-testid="live-status" data-status={status}>
      <span
        aria-hidden="true"
        className={`inline-block size-1.5 rounded-full ${status === "live" ? "animate-live bg-good" : "bg-line-strong"}`}
      />
      {status === "live" ? "Live" : status === "connecting" ? "Connecting" : "Reconnecting"}
    </span>
  );
}

/**
 * Activity list that merges what the server rendered with events that
 * arrived since. Duplicates are removed by event id.
 */
export function ActivityFeed({
  initial,
  basePath,
  limit,
  types,
  emptyTitle = "No research activity yet",
  emptyBody = "Activity appears here the moment an agent connects and starts working.",
}: {
  initial: ActivityEventView[];
  basePath: string;
  limit?: number;
  /** Restrict live events to these types, to match a filtered server list. */
  types?: string[];
  emptyTitle?: string;
  emptyBody?: string;
}) {
  const live = useContext(LiveContext);
  // Ids the server rendered on first paint; anything else arrived live.
  const [known] = useState(() => new Set(initial.map((event) => event.id)));
  const events = useMemo(() => {
    const byId = new Map<number, ActivityEventView>();
    for (const event of live.events) if (!types || types.includes(event.type)) byId.set(event.id, event);
    for (const event of initial) byId.set(event.id, event);
    const merged = [...byId.values()].sort((a, b) => b.id - a.id);
    return limit ? merged.slice(0, limit) : merged;
  }, [initial, live.events, limit, types]);

  if (events.length === 0) return <EmptyState title={emptyTitle}>{emptyBody}</EmptyState>;

  return (
    <ol className="divide-rows" data-testid="activity-feed" aria-live="polite" aria-relevant="additions">
      {events.map((event) => {
        const fresh = !known.has(event.id);
        return (
          <li
            key={event.id}
            data-event-id={event.id}
            data-testid="activity-item"
            className={`flex items-baseline gap-2.5 py-2 text-[13.5px] leading-snug text-ink-soft ${fresh ? "animate-rise-in" : ""}`}
          >
            <span aria-hidden="true" className={`relative top-[-1px] inline-block size-1.5 shrink-0 rounded-full ${FAMILY[event.type] ?? "bg-line-strong"}`} />
            <span className="min-w-0 flex-1 break-words">
              <ActivityText event={event} basePath={basePath} />
              {event.isSimulated ? <SimTag className="ml-1.5 align-[1px]" /> : null}
            </span>
            <RelativeTime date={event.createdAt} className="meta shrink-0" />
          </li>
        );
      })}
    </ol>
  );
}

export function ActivityMoreLink({ href }: { href: string }) {
  return (
    <Link href={href} className="meta link-quiet mt-2 inline-block">
      All activity →
    </Link>
  );
}
