"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type CampaignTab = { key: string; label: string; count?: number };

export function CampaignTabs({ basePath, tabs }: { basePath: string; tabs: CampaignTab[] }) {
  const pathname = usePathname() ?? basePath;
  const rest = pathname.startsWith(basePath) ? pathname.slice(basePath.length) : "";
  const current = rest.split("/")[1] || "overview";
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <nav aria-label="Research sections" className="flex min-w-max gap-0.5 border-b border-line">
        {tabs.map((tab) => {
          const active = tab.key === current;
          return (
            <Link
              key={tab.key}
              href={tab.key === "overview" ? basePath : `${basePath}/${tab.key}`}
              aria-current={active ? "page" : undefined}
              scroll={false}
              className={`-mb-px flex items-baseline gap-1.5 border-b-2 px-2.5 py-2 text-[13.5px] transition-colors ${
                active ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {tab.label}
              {tab.count !== undefined ? <span className="font-mono text-[11px] tabular-nums text-muted">{tab.count}</span> : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
