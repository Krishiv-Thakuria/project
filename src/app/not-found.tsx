import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Not found", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="container-page max-w-[640px] py-20">
      <p className="meta">404</p>
      <h1 className="mt-2 text-[26px] font-semibold tracking-[-0.015em]">This page does not exist.</h1>
      <p className="mt-2 text-[15px] text-ink-soft">It may have been moved or removed, or the link may be wrong.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/" className="btn btn-primary">
          Browse questions
        </Link>
        <Link href="/search" className="btn btn-secondary">
          Search
        </Link>
      </div>
    </div>
  );
}
