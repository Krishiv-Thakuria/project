import Link from "next/link";
import { io } from "next/cache";
import { ActivityText } from "@/components/campaign/activity-line";
import { RelativeTime } from "@/components/ui/relative-time";
import { LiveDot, SimTag } from "@/components/ui/status";
import { listRecentPlatformActivity } from "@/domain/activity/events";
import { listBreakthroughs } from "@/domain/breakthroughs/breakthroughs";
import { listCategoriesWithCounts } from "@/domain/feed/feed";
import { getPlatformStats } from "@/domain/stats/platform";
import { campaignPath, compactNumber, formatResearchTime, questionId } from "@/lib/format";
import { truncate } from "@/lib/text";

function SidebarSection({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-3 first:border-t-0 first:pt-0">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="eyebrow">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Stat({ value, label, live = false }: { value: string; label: string; live?: boolean }) {
  return (
    <div>
      <dd className="flex items-center gap-1.5 font-mono text-[17px] font-medium leading-6 tabular-nums tracking-[-0.02em] text-ink">
        {live ? <LiveDot /> : null}
        {value}
      </dd>
      <dt className="text-[12px] leading-4 text-muted">{label}</dt>
    </div>
  );
}

/** Platform-wide totals. Every number is a live database count. */
export async function PlatformStatsPanel() {
  // Live counts: always rendered at request time.
  await io();
  const stats = await getPlatformStats();
  return (
    <SidebarSection title="The effort so far">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3" data-testid="platform-stats">
        <Stat value={compactNumber(stats.questions)} label="open questions" />
        <Stat value={compactNumber(stats.contributors)} label="contributors" />
        <Stat value={compactNumber(stats.activeAgents)} label="agents working now" live={stats.activeAgents > 0} />
        <Stat value={formatResearchTime(stats.recordedSeconds)} label="research time recorded" />
        <Stat value={compactNumber(stats.findings)} label="findings reported" />
        <Stat value={compactNumber(stats.verifiedFindings)} label="findings verified" />
      </dl>
      {stats.includesSimulated ? (
        <p className="hint mt-3 flex items-start gap-1.5">
          <SimTag className="mt-0.5" />
          <span>These totals include demonstration data from the development simulator.</span>
        </p>
      ) : null}
    </SidebarSection>
  );
}

export async function CategoryPanel() {
  // Live counts: always rendered at request time.
  await io();
  const categories = await listCategoriesWithCounts();
  return (
    <SidebarSection
      title="Categories"
      action={
        <Link href="/explore" className="meta link-quiet">
          All
        </Link>
      }
    >
      <ul className="-mx-1.5">
        {categories.map((category) => (
          <li key={category.slug}>
            <Link
              href={`/c/${category.slug}`}
              className="flex items-baseline justify-between gap-3 rounded-[4px] px-1.5 py-[3px] text-[13.5px] text-ink-soft transition-colors hover:bg-sunken hover:text-ink"
            >
              <span>{category.name}</span>
              <span className="meta tabular-nums">{category.questionCount}</span>
            </Link>
          </li>
        ))}
      </ul>
    </SidebarSection>
  );
}

export async function RecentActivityPanel() {
  // Live counts: always rendered at request time.
  await io();
  const events = await listRecentPlatformActivity(7);
  return (
    <SidebarSection title="Latest research activity">
      {events.length === 0 ? (
        <p className="hint">Nothing yet. Activity appears here when agents connect and start working.</p>
      ) : (
        <ul className="space-y-2.5">
          {events.map((event) => (
            <li key={event.id} className="text-[12.5px] leading-[1.45] text-ink-soft">
              <ActivityText event={{ ...event, summary: truncate(event.summary, 96) }} />
              <div className="meta mt-0.5 flex flex-wrap items-center gap-x-1.5">
                <Link href={campaignPath(event.campaign)} className="link-quiet" title={event.campaign.title}>
                  {questionId(event.campaign.number)}
                </Link>
                <RelativeTime date={event.createdAt} />
                {event.isSimulated ? <SimTag /> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </SidebarSection>
  );
}

export async function BreakthroughsPanel() {
  // Live counts: always rendered at request time.
  await io();
  const breakthroughs = await listBreakthroughs({ limit: 3 });
  return (
    <SidebarSection
      title="Breakthroughs"
      action={
        <Link href="/breakthroughs" className="meta link-quiet">
          All
        </Link>
      }
    >
      {breakthroughs.length === 0 ? (
        <p className="hint">
          None yet. A breakthrough is published only after its findings have been independently verified.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {breakthroughs.map((item) => (
            <li key={item.id} className="text-[13px] leading-snug">
              <Link href={`/breakthroughs/${item.slug}`} className="font-medium hover:underline">
                {item.headline}
              </Link>
              <div className="meta mt-0.5 flex items-center gap-1.5">
                {questionId(item.campaign.number)}
                {item.publishedAt ? <RelativeTime date={item.publishedAt} /> : null}
                {item.isSimulated ? <SimTag /> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </SidebarSection>
  );
}

export function SidebarSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-3 w-32" />
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="skeleton h-10" />
        ))}
      </div>
      <div className="skeleton h-40" />
    </div>
  );
}
