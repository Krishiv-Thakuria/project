"use client";

import Link from "next/link";
import { signOutAction } from "@/app/actions/auth";
import { Avatar } from "@/components/ui/avatar";
import { Menu, menuItemClass, MenuSeparator } from "@/components/ui/menu";

export function AccountMenu({
  name,
  username,
  isModerator,
}: {
  name: string;
  username: string | null;
  isModerator: boolean;
}) {
  return (
    <Menu
      label="Account menu"
      triggerClassName="flex items-center rounded-[5px] p-1 transition-colors hover:bg-sunken"
      trigger={<Avatar seed={username ?? name} size={24} />}
    >
      <div className="px-2 pb-1.5 pt-1">
        <div className="truncate text-[13px] font-medium text-ink">{name}</div>
        {username ? <div className="meta truncate">@{username}</div> : null}
      </div>
      <MenuSeparator />
      {username ? (
        <Link href={`/u/${username}`} className={menuItemClass}>
          Profile
        </Link>
      ) : (
        <Link href="/settings" className={menuItemClass}>
          Choose a username
        </Link>
      )}
      <Link href="/contributions" className={menuItemClass}>
        My contributions
      </Link>
      <Link href="/pose/drafts" className={menuItemClass}>
        My drafts
      </Link>
      <Link href="/notifications" className={menuItemClass}>
        Notifications
      </Link>
      <Link href="/settings" className={menuItemClass}>
        Settings
      </Link>
      {isModerator ? (
        <>
          <MenuSeparator />
          <Link href="/mod" className={menuItemClass}>
            Moderation
          </Link>
        </>
      ) : null}
      <MenuSeparator />
      <form action={signOutAction}>
        <button type="submit" className={menuItemClass}>
          Sign out
        </button>
      </form>
    </Menu>
  );
}
