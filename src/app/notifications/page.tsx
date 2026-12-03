import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireViewer } from "@/auth/session";
import { MarkAllReadButton, NotificationRow } from "@/components/settings/notification-list";
import { EmptyState, ListSkeleton } from "@/components/ui/empty";
import { listNotifications } from "@/domain/notifications/notifications";
import { firstParam, positiveInt, withQuery } from "@/lib/params";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

const PAGE_SIZE = 40;

async function Content({ searchParams }: PageProps<"/notifications">) {
  const [params, viewer] = await Promise.all([searchParams, requireViewer("/notifications")]);
  const unreadOnly = firstParam(params.filter) === "unread";
  const page = positiveInt(params.p, 200) ?? 1;
  const items = await listNotifications(viewer, { limit: PAGE_SIZE + 1, offset: (page - 1) * PAGE_SIZE, unreadOnly });
  const visible = items.slice(0, PAGE_SIZE);
  const anyUnread = visible.some((item) => !item.read);

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
        <div>
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">Notifications</h1>
          <nav aria-label="Filter" className="mt-2 flex gap-1.5">
            <Link href="/notifications" className={`chip ${unreadOnly ? "chip-neutral" : "chip-accent"}`} aria-current={unreadOnly ? undefined : "page"}>
              All
            </Link>
            <Link href="/notifications?filter=unread" className={`chip ${unreadOnly ? "chip-accent" : "chip-neutral"}`} aria-current={unreadOnly ? "page" : undefined}>
              Unread
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <MarkAllReadButton disabled={!anyUnread} />
          <Link href="/settings#notifications" className="btn btn-ghost btn-sm">
            Preferences
          </Link>
        </div>
      </header>
      {visible.length === 0 ? (
        <EmptyState className="mt-6" title={unreadOnly ? "Nothing unread" : "No notifications yet"}>
          Follow a question or contribute to one, and updates about findings, verification and breakthroughs will arrive here.
        </EmptyState>
      ) : (
        <ul className="divide-rows">{visible.map((item) => <NotificationRow key={item.id} item={item} />)}</ul>
      )}
      {page > 1 || items.length > PAGE_SIZE ? (
        <nav aria-label="Pagination" className="mt-4 flex justify-between border-t border-line pt-3 text-[13.5px]">
          {page > 1 ? (
            <Link className="link" href={withQuery("/notifications", { filter: unreadOnly ? "unread" : null, p: page > 2 ? page - 1 : null })}>
              ← Newer
            </Link>
          ) : (
            <span />
          )}
          {items.length > PAGE_SIZE ? (
            <Link className="link" href={withQuery("/notifications", { filter: unreadOnly ? "unread" : null, p: page + 1 })}>
              Older →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}

export default function NotificationsPage(props: PageProps<"/notifications">) {
  return (
    <div className="container-page max-w-[760px] py-8">
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <Content {...props} />
      </Suspense>
    </div>
  );
}
