"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { markAllReadAction, markNotificationReadAction } from "@/app/actions/account";
import { RelativeTime } from "@/components/ui/relative-time";
import type { NotificationView } from "@/domain/notifications/notifications";

export function MarkAllReadButton({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className="btn btn-secondary btn-sm"
      disabled={disabled || pending}
      onClick={() =>
        startTransition(async () => {
          await markAllReadAction();
          router.refresh();
        })
      }
    >
      Mark all as read
    </button>
  );
}

export function NotificationRow({ item }: { item: NotificationView }) {
  const router = useRouter();
  return (
    <li className="relative py-3 pl-4" data-testid="notification" data-read={item.read}>
      {item.read ? null : <span className="absolute left-0 top-[19px] h-1.5 w-1.5 rounded-full bg-accent" aria-label="Unread" role="img" />}
      <Link
        href={item.url}
        className={`block text-[14.5px] leading-snug hover:underline ${item.read ? "text-ink-soft" : "font-medium text-ink"}`}
        onClick={() => {
          if (!item.read) void markNotificationReadAction(item.id).then(() => router.refresh());
        }}
      >
        {item.title}
      </Link>
      {item.body ? <p className="mt-0.5 line-clamp-2 text-[13.5px] text-ink-soft">{item.body}</p> : null}
      <p className="meta mt-0.5">
        <RelativeTime date={item.createdAt} suffix=" ago" />
        {item.campaignTitle ? ` · ${item.campaignTitle}` : ""}
      </p>
    </li>
  );
}
