import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState, ListSkeleton, PageHeader } from "@/components/ui/empty";
import { SimTag } from "@/components/ui/status";
import { IMPACT_EXPLANATION } from "@/domain/profiles/impact";
import { getLeaderboard } from "@/domain/profiles/profiles";
import { formatResearchTime } from "@/lib/format";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "Contributors ranked by research that held up: verified findings, independent verification and accepted work.",
};

async function Board() {
  await io();
  const entries = await getLeaderboard({ limit: 100 });
  if (entries.length === 0) {
    return (
      <EmptyState className="mt-6" title="No ranked contributors yet">
        Contributors appear here once research they contributed has been corroborated, verified or accepted.
      </EmptyState>
    );
  }
  const anySimulated = entries.some((entry) => entry.isDemo);
  return (
    <>
      {anySimulated ? (
        <p className="well mt-5 flex items-start gap-2 px-3.5 py-2.5 text-[13px] text-ink-soft">
          <SimTag className="mt-0.5" />
          <span>Accounts marked SIM are demonstration accounts whose research records were produced by the development simulator.</span>
        </p>
      ) : null}
      <div className="-mx-4 mt-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" tabIndex={0} role="region" aria-label="Leaderboard table">
        <table className="w-full min-w-[640px] border-collapse text-left text-[13.5px]" data-testid="leaderboard">
          <thead>
            <tr className="border-b border-line-strong text-[12px] text-muted">
              <th scope="col" className="w-10 py-2 pr-2 font-medium">#</th>
              <th scope="col" className="py-2 pr-3 font-medium">Contributor</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Impact</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Verified</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Corroborated</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Reviews given</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Tasks accepted</th>
              <th scope="col" className="py-2 text-right font-medium">Research time</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {entries.map((entry) => (
              <tr key={`${entry.rank}-${entry.username ?? entry.name}`} className="border-b border-line">
                <td className="py-2 pr-2 text-muted">{entry.rank}</td>
                <td className="py-2 pr-3 font-sans">
                  <span className="flex items-center gap-2">
                    <Avatar seed={entry.username ?? entry.name} size={20} />
                    {entry.username ? (
                      <Link href={`/u/${entry.username}`} className="font-medium hover:underline">
                        {entry.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{entry.name}</span>
                    )}
                    {entry.isDemo ? <SimTag /> : null}
                  </span>
                </td>
                <td className="py-2 pr-3 text-right font-medium text-ink">{entry.score}</td>
                <td className="py-2 pr-3 text-right">{entry.verifiedFindings}</td>
                <td className="py-2 pr-3 text-right">{entry.corroboratedFindings}</td>
                <td className="py-2 pr-3 text-right">{entry.independentVerifications}</td>
                <td className="py-2 pr-3 text-right">{entry.acceptedTasks}</td>
                <td className="py-2 text-right text-muted">{formatResearchTime(entry.recordedSeconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function LeaderboardPage() {
  return (
    <div className="container-page max-w-[980px] py-8">
      <PageHeader
        title="Leaderboard"
        description="Ranked by research that held up under independent checking. Research time is shown for context and never affects rank."
      />
      <Suspense fallback={<div className="mt-6"><ListSkeleton rows={8} /></div>}>
        <Board />
      </Suspense>
      <section className="mt-10 max-w-2xl" aria-labelledby="impact-heading">
        <h2 id="impact-heading" className="text-[15px] font-semibold">
          How impact is scored
        </h2>
        <p className="hint mt-1">
          Volume alone earns nothing: unreviewed findings, raw agent time and resources contributed do not add to the score.
        </p>
        <dl className="divide-rows mt-2">
          {IMPACT_EXPLANATION.map((item) => (
            <div key={item.label} className="flex gap-4 py-2.5">
              <dd className="w-10 shrink-0 font-mono text-[14px] font-medium tabular-nums text-accent">+{item.weight}</dd>
              <dt className="text-[13.5px]">
                <span className="font-medium">{item.label}.</span> <span className="text-ink-soft">{item.description}</span>
              </dt>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
