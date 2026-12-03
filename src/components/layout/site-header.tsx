import Link from "next/link";
import { Suspense } from "react";
import { isModerator } from "@/auth/policies";
import { getViewer } from "@/auth/session";
import { BellIcon, BrandMark, PlusIcon, SearchIcon } from "@/components/ui/icons";
import { brand } from "@/config/brand";
import { countUnreadNotifications } from "@/domain/notifications/notifications";
import { AccountMenu } from "./account-menu";
import { MobileNav } from "./mobile-nav";
import { NavLinkList, NavLinks, SignInLink } from "./nav-links";

async function AccountArea() {
  const viewer = await getViewer();
  if (!viewer) return <SignInLink />;
  const unread = await countUnreadNotifications(viewer.userId);
  return (
    <>
      <Link
        href="/notifications"
        className="relative flex size-8 items-center justify-center rounded-[5px] text-ink-soft transition-colors hover:bg-sunken hover:text-ink"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
      >
        <BellIcon size={17} />
        {unread > 0 ? (
          <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-accent px-[3px] font-mono text-[9px] font-medium leading-none text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </Link>
      <AccountMenu name={viewer.name} username={viewer.username} isModerator={isModerator(viewer)} />
    </>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur-sm">
      <div className="container-page relative flex h-12 items-center gap-1">
        <Link href="/" className="mr-2 flex shrink-0 items-center gap-1.5 rounded-[4px] py-1 pr-1" aria-label={`${brand.name} home`}>
          <BrandMark className="text-accent" />
          <span className="text-[15px] font-semibold tracking-[-0.015em]">{brand.name}</span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center md:flex">
          <Suspense fallback={<NavLinkList />}>
            <NavLinks />
          </Suspense>
        </nav>

        <div className="flex-1" />

        <form action="/search" method="get" role="search" className="relative hidden lg:block">
          <SearchIcon size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            name="q"
            aria-label="Search questions, findings and people"
            placeholder="Search"
            maxLength={200}
            className="input h-8 w-52 py-1 pl-7.5 text-[13px] transition-[width] focus:w-72"
          />
        </form>
        <Link
          href="/search"
          className="hidden size-8 items-center justify-center rounded-[5px] text-ink-soft hover:bg-sunken hover:text-ink md:flex lg:hidden"
          aria-label="Search"
        >
          <SearchIcon size={17} />
        </Link>

        <Link href="/pose" className="btn btn-primary ml-1.5">
          <PlusIcon size={14} className="-ml-0.5 hidden sm:block" />
          <span className="sm:hidden">Pose</span>
          <span className="hidden sm:inline">Pose a question</span>
        </Link>

        <div className="flex min-w-8 items-center justify-end gap-0.5">
          <Suspense fallback={<div className="h-8 w-[60px]" aria-hidden="true" />}>
            <AccountArea />
          </Suspense>
        </div>

        <MobileNav />
      </div>
    </header>
  );
}
