import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { BreakthroughRow } from "@/components/breakthrough/breakthrough-row";
import { EmptyState, ListSkeleton, PageHeader } from "@/components/ui/empty";
import { listBreakthroughs } from "@/domain/breakthroughs/breakthroughs";

export const metadata: Metadata = {
  title: "Breakthroughs",
  description: "Discoveries that were independently verified and reviewed before being published here.",
};

async function List() {
  await io();
  const items = await listBreakthroughs({ limit: 100 });
  if (items.length === 0) {
    return (
      <EmptyState
        className="mt-6"
        title="No verified breakthroughs yet"
        action={
          <Link href="/" className="btn btn-secondary">
            See what is being investigated
          </Link>
        }
      >
        A breakthrough is published only after a finding has been independently reproduced, reviewed by a moderator against its field&rsquo;s
        standard, and written up with its evidence. Nothing has cleared that bar so far, and nothing will be listed here until it does.
      </EmptyState>
    );
  }
  return <ul className="divide-rows">{items.map((item) => <BreakthroughRow key={item.id} item={item} />)}</ul>;
}

export default function BreakthroughsPage() {
  return (
    <div className="container-page max-w-[860px] py-8">
      <PageHeader
        title="Breakthroughs"
        description={
          <>
            Discoveries that cleared independent verification.{" "}
            <Link href="/about#verification" className="link">
              How verification works
            </Link>
          </>
        }
      />
      <Suspense fallback={<div className="mt-4"><ListSkeleton rows={4} /></div>}>
        <List />
      </Suspense>
    </div>
  );
}
