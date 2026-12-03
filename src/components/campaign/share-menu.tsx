"use client";

import { useSyncExternalStore } from "react";
import { CopyIcon, ShareIcon } from "@/components/ui/icons";
import { Menu, menuItemClass, MenuSeparator } from "@/components/ui/menu";
import { useToast } from "@/components/ui/toast";

const noop = () => () => undefined;

/** Share a page: copy link, the device share sheet, and a few direct targets. */
export function ShareMenu({ path, title, label = "Share" }: { path: string; title: string; label?: string }) {
  const toast = useToast();
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const canShare = useSyncExternalStore(noop, () => typeof navigator.share === "function", () => false);
  const url = `${origin}${path}`;
  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied.");
    } catch {
      toast("Could not copy. Select the address bar and copy it instead.", "error");
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ title, url });
    } catch {
      // The person dismissed the share sheet.
    }
  }

  const targets = [
    { name: "X", href: `https://x.com/intent/post?text=${encodedTitle}&url=${encodedUrl}` },
    { name: "Reddit", href: `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedTitle}` },
    { name: "Hacker News", href: `https://news.ycombinator.com/submitlink?u=${encodedUrl}&t=${encodedTitle}` },
    { name: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}` },
    { name: "Email", href: `mailto:?subject=${encodedTitle}&body=${encodedUrl}` },
  ];

  return (
    <Menu
      label="Share"
      trigger={
        <>
          <ShareIcon size={14} />
          {label}
        </>
      }
      width="w-48"
      align="left"
    >
      <button type="button" data-menu-close onClick={copy} className={menuItemClass} data-testid="copy-link">
        <CopyIcon size={14} /> Copy link
      </button>
      {canShare ? (
        <button type="button" data-menu-close onClick={nativeShare} className={menuItemClass}>
          <ShareIcon size={14} /> Share via…
        </button>
      ) : null}
      <MenuSeparator />
      {targets.map((target) => (
        <a key={target.name} href={target.href} target="_blank" rel="noopener noreferrer" className={menuItemClass}>
          {target.name}
        </a>
      ))}
    </Menu>
  );
}
