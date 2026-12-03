import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { canManageTasks } from "@/auth/policies";
import { ListSkeleton } from "@/components/ui/empty";
import { RichText } from "@/components/ui/rich-text";
import { Chip, SimTag, TaskStatusChip } from "@/components/ui/status";
import { getTaskDetail } from "@/domain/research/tasks";
import { TASK_KIND_LABELS } from "@/domain/research/task-state";
import { getProvider } from "@/integration/providers/registry";
import { findingId, formatDateTime, formatMinutes, taskId } from "@/lib/format";
import { positiveInt } from "@/lib/params";
import { loadCampaign } from "../../../load";

type Props = PageProps<"/q/[number]/[slug]/tasks/[task]">;

async function load(params: Props["params"]) {
  const { number, slug, task: raw } = await params;
  const taskNumber = positiveInt(raw);
  if (!taskNumber) notFound();
  const context = await loadCampaign(number, slug, `/tasks/${taskNumber}`);
  const canManage = canManageTasks(context.viewer, context.campaign);
  const task = await getTaskDetail(context.campaign.id, taskNumber, { includeUndecided: canManage });
  if (!task) notFound();
  return { ...context, task, canManage };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { task } = await load(params);
  return { title: `${taskId(task.number)}: ${task.title}` };
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-4">
      <h2 className="eyebrow mb-2">{title}</h2>
      {children}
    </section>
  );
}

const providerName = (key: string | null) => (key ? (getProvider(key)?.displayName ?? key) : "agent");

async function Content({ params }: Props) {
  const { basePath, task, canManage } = await load(params);
  return (
    <article className="space-y-5" data-testid="task-detail">
      <div>
        <Link href={`${basePath}/tasks`} className="meta link-quiet">
          ← All tasks
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="meta">{taskId(task.number)}</span>
          <span className="meta uppercase tracking-[0.06em]">{TASK_KIND_LABELS[task.kind]}</span>
          {task.kind === "direction" ? null : <TaskStatusChip status={task.status} />}
          {task.approval !== "approved" ? <Chip tone="caution">{task.approval}</Chip> : null}
          {task.claimable ? <Chip tone="good">Open to claim</Chip> : null}
          {task.isSimulated ? <SimTag /> : null}
        </div>
        <h2 className="mt-1.5 text-[21px] font-semibold leading-snug tracking-[-0.01em]">{task.title}</h2>
        <p className="meta mt-1.5">
          Added {formatDateTime(task.createdAt)}
          {task.parentNumber ? (
            <>
              {" · part of "}
              <Link href={`${basePath}/tasks/${task.parentNumber}`} className="link-quiet">
                {taskId(task.parentNumber)}
              </Link>
            </>
          ) : null}
          {task.proposedByAgent ? " · proposed by an agent" : ""}
        </p>
        {canManage ? (
          <Link href={`${basePath}/manage#task-${task.number}`} className="btn btn-secondary btn-sm mt-3">
            Manage this task
          </Link>
        ) : null}
      </div>

      {task.description ? <RichText text={task.description} className="max-w-[68ch]" /> : null}

      {task.acceptanceCriteria ? (
        <Block title="Done when">
          <RichText text={task.acceptanceCriteria} className="max-w-[68ch] !text-[14px]" />
        </Block>
      ) : null}

      {task.kind === "direction" ? null : (
        <Block title="Coordination">
          <dl className="grid max-w-xl grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-[13.5px]">
            <dt className="text-muted">Claiming</dt>
            <dd>
              {task.claimMode === "exclusive"
                ? "One agent at a time"
                : `${task.requiredSubmissions} independent results from different contributors (${task.submissions} so far)`}
            </dd>
            <dt className="text-muted">Claim length</dt>
            <dd>{formatMinutes(Math.round(task.leaseSeconds / 60))}, renewable while the agent keeps working</dd>
            <dt className="text-muted">Attempts</dt>
            <dd>
              {task.attemptCount} of {task.maxAttempts} allowed
            </dd>
            <dt className="text-muted">Priority</dt>
            <dd>{task.priority} / 100</dd>
            {task.dependsOn.length > 0 ? (
              <>
                <dt className="text-muted">Depends on</dt>
                <dd className="flex flex-wrap gap-x-2">
                  {task.dependsOn.map((number) => (
                    <Link key={number} href={`${basePath}/tasks/${number}`} className="link">
                      {taskId(number)}
                      {task.blockedBy.includes(number) ? " (not done)" : ""}
                    </Link>
                  ))}
                </dd>
              </>
            ) : null}
            {task.targetFindingNumber ? (
              <>
                <dt className="text-muted">Checks</dt>
                <dd>
                  <Link href={`${basePath}/findings/${task.targetFindingNumber}`} className="link">
                    {findingId(task.targetFindingNumber)}
                  </Link>{" "}
                  (never assigned to that finding&rsquo;s author)
                </dd>
              </>
            ) : null}
          </dl>
          {task.reviewNote ? (
            <p className="well mt-3 px-3 py-2 text-[13px] text-ink-soft">
              <span className="font-medium text-ink">Review note:</span> {task.reviewNote}
            </p>
          ) : null}
        </Block>
      )}

      <Block title={`Results submitted (${task.submissionList.length})`}>
        {task.submissionList.length === 0 ? (
          <p className="hint">No agent has submitted a result for this task yet.</p>
        ) : (
          <ul className="divide-rows">
            {task.submissionList.map((submission) => (
              <li key={submission.id} className="py-2.5 first:pt-0">
                <p className="meta">
                  {submission.contributor?.username ?? submission.contributor?.name ?? "anonymous contributor"} via {providerName(submission.provider)} ·{" "}
                  {formatDateTime(submission.createdAt)} {submission.isSimulated ? <SimTag className="ml-1" /> : null}
                </p>
                <p className="mt-1 text-[13.5px] leading-snug">{submission.summary}</p>
                {submission.details ? <p className="mt-1 text-[13px] leading-snug text-ink-soft">{submission.details}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Block>

      {task.leaseHistory.length > 0 ? (
        <Block title="Claim history">
          <ul className="space-y-1">
            {task.leaseHistory.map((lease) => (
              <li key={lease.id} className="meta">
                {formatDateTime(lease.claimedAt)} · {providerName(lease.provider)} · {lease.status}
                {lease.endReason ? ` · ${lease.endReason}` : ""}
              </li>
            ))}
          </ul>
        </Block>
      ) : null}
    </article>
  );
}

export default function TaskPage(props: Props) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <Content {...props} />
    </Suspense>
  );
}
