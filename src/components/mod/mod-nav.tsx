"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/mod", label: "Reports" },
  { href: "/mod/findings", label: "Finding review" },
  { href: "/mod/breakthroughs", label: "Breakthroughs" },
  { href: "/mod/questions", label: "Questions" },
  { href: "/mod/log", label: "Audit log" },
  { href: "/mod/roles", label: "Roles" },
];

export function ModNav() {
  const pathname = usePathname();
  return (
    <div className="-mx-4 mt-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <nav aria-label="Moderation sections" className="flex min-w-max gap-0.5 border-b border-line">
        {LINKS.map((link) => {
          const active = link.href === "/mod" ? pathname === "/mod" : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`-mb-px border-b-2 px-3 py-2 text-[13.5px] transition-colors ${
                active ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
