"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CloseIcon, MenuIcon, SearchIcon } from "@/components/ui/icons";
import { PRIMARY_LINKS } from "./nav-links";

/** Collapsible navigation for narrow screens. */
export function MobileNav() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        className="btn btn-ghost px-2"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="mobile-nav"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <CloseIcon size={18} /> : <MenuIcon size={18} />}
      </button>
      {open ? (
        <div id="mobile-nav" className="absolute inset-x-0 top-full z-40 border-b border-line-strong bg-paper shadow-[0_12px_24px_rgb(32_32_30/0.08)]">
          <div className="container-page py-3">
            <form action="/search" method="get" role="search" className="relative mb-2">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="search"
                name="q"
                aria-label="Search questions, findings and people"
                placeholder="Search questions, findings, people"
                className="input pl-8"
                maxLength={200}
              />
            </form>
            <nav aria-label="Primary" className="flex flex-col">
              {PRIMARY_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="rounded-[4px] px-2 py-2.5 text-[15px] text-ink hover:bg-sunken"
                >
                  {link.label}
                </Link>
              ))}
              <Link href="/pose" onClick={() => setOpen(false)} className="rounded-[4px] px-2 py-2.5 text-[15px] font-medium text-accent hover:bg-sunken">
                Pose a question
              </Link>
            </nav>
          </div>
        </div>
      ) : null}
    </div>
  );
}
