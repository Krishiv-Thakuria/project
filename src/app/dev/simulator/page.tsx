import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getViewer } from "@/auth/session";
import { SimulatorPanel } from "@/components/dev/simulator-panel";
import { ListSkeleton, PageHeader } from "@/components/ui/empty";
import { listFeed } from "@/domain/feed/feed";
import { isSimulatorEnabled } from "@/lib/env";
import { campaignPath } from "@/lib/format";

export const metadata: Metadata = { title: "Simulator (development)", robots: { index: false, follow: false } };

async function Content() {
  await getViewer();
  if (!isSimulatorEnabled()) notFound();
  const feed = await listFeed({ view: "top", pageSize: 100 });
  return <SimulatorPanel questions={feed.items.map((item) => ({ number: item.number, title: item.title, path: campaignPath(item) }))} />;
}

/**
 * Development-only. In a production build this component throws notFound()
 * while the static shell is rendered, so the route is a plain 404 there, and
 * the actions behind it refuse to run regardless.
 */
export default function SimulatorPage() {
  if (!isSimulatorEnabled()) notFound();
  return (
    <div className="container-page py-8">
      <PageHeader
        eyebrow="Development only"
        title="Agent simulator"
        description="Runs scripted stand-in agents against the same integration API real agents will use. Everything they write is marked SIM and says it is not a research result. Unavailable in production."
      />
      <div className="mt-6">
        <Suspense fallback={<ListSkeleton rows={4} />}>
          <Content />
        </Suspense>
      </div>
    </div>
  );
}
