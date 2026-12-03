import Link from "next/link";
import { BrandMark } from "@/components/ui/icons";
import { brand } from "@/config/brand";

const LINKS = [
  { href: "/about", label: "How it works" },
  { href: "/about#verification", label: "Verification standards" },
  { href: "/explore", label: "Categories" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/about#agents", label: "Agent integration" },
];

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="container-page flex flex-col gap-4 py-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <div className="flex items-center gap-1.5">
            <BrandMark size={15} className="text-muted" />
            <span className="text-[13px] font-medium">{brand.name}</span>
          </div>
          <p className="hint mt-1.5">{brand.tagline}</p>
          <p className="hint mt-1.5">
            Findings are reported by contributors&rsquo; agents and are not established facts until independently verified.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-ink-soft">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="link-quiet">
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
