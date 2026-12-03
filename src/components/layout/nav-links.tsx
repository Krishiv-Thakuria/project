"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const PRIMARY_LINKS = [
  { href: "/explore", label: "Explore", match: ["/explore", "/c/"] },
  { href: "/breakthroughs", label: "Breakthroughs", match: ["/breakthroughs"] },
  { href: "/leaderboard", label: "Leaderboard", match: ["/leaderboard"] },
  { href: "/about", label: "About", match: ["/about"] },
] as const;

function isActive(pathname: string | null, match: readonly string[]): boolean {
  return !!pathname && match.some((prefix) => pathname === prefix || pathname.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`));
}

/** Desktop navigation with the current section marked. */
export function NavLinks() {
  const pathname = usePathname();
  return <NavLinkList pathname={pathname} />;
}

/** Rendered while the pathname is not yet known (prerendered shell). */
export function NavLinkList({ pathname = null }: { pathname?: string | null }) {
  return (
    <>
      {PRIMARY_LINKS.map((link) => {
        const active = isActive(pathname, link.match);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-[4px] px-2 py-1 text-[13.5px] transition-colors hover:bg-sunken hover:text-ink ${
              active ? "font-medium text-ink" : "text-ink-soft"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </>
  );
}

/** "Sign in" link that returns to the current page afterwards. */
export function SignInLink({ className = "btn btn-ghost", children = "Sign in" }: { className?: string; children?: React.ReactNode }) {
  const pathname = usePathname();
  const skip = !pathname || pathname === "/" || pathname.startsWith("/sign-");
  return (
    <Link href={skip ? "/sign-in" : `/sign-in?next=${encodeURIComponent(pathname)}`} className={className}>
      {children}
    </Link>
  );
}
