import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { canManageTasks } from "@/auth/policies";
import { signInPath } from "@/auth/session";
import { ArchiveButton, ProposalButtons, ReopenButton, ReviewControls } from "@/components/manage/task-controls";
import { TaskForm, type TaskFormValues } from "@/components/manage/task-form";
import { EmptyState, ListSkeleton } from "@/components/ui/empty";
import { RichText } from "@/components/ui/rich-text";
import { SimTag, TaskStatusChip } from "@/components/ui/status";
import { TASK_KIND_LABELS, TASK_REOPENABLE_STATUSES } from "@/domain/research/task-state";
import { getTaskDetail, listTasks, type TaskView } from "@/domain/research/tasks";
import { questionId, taskId } from "@/lib/format";
import { loadCampaign } from "../load";

type Props = PageProps<"/q/[number]/[slug]/manage">;

export const metadata: Metadata = { title: "Manage research", robots: { index: false } };

function toFormValues(task: TaskView): TaskFormValues {
  return {
    kind: task.kind,
    title: task.title,
    description: task.description,
    acceptanceCriteria: task.acceptanceCriteria ?? "",
    parentNumber: task.parentNumber,
    dependsOn: task.dependsOn,
    priority: task.priority,
    claimMode: task.claimMode,
    requiredSubmissions: task.requiredSubmissions,
    leaseMinutes: Math.max(1, Math.round(task.leaseSeconds / 60)),
    targetFindingNumber: task.targetFindingNumber,
  };
}

function TaskHeading({ task, basePath }: { task: TaskView; basePath: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="meta">{taskId(task.number)}</span>
      <span className="meta uppercase tracking-[0.06em]">{TASK_KIND_LABELS[task.kind]}</span>
      {task.kind === "direction" ? null : <TaskStatusChip status={task.status} />}
      {task.isSimulated ? <SimTag /> : null}
      <Link href={`${basePath}/tasks/${task.number}`} className="min-w-0 text-[14.5px] font-medium hover:underline">
        {task.title}
      </Link>
    </div>
  );
}

function Section({ title, count, hint, children }: { title: string; count?: number; hint?: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-5">
      <h2 className="text-[15px] font-semibold">
        {title}
        {count !== undefined ? <span className="meta ml-2">{count}</span> : null}
      </h2>
      {hint ? <p className="hint mt-0.5">{hint}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

async function Content({ params }: Props) {
  const { number, slug } = await params;
  const { campaign, viewer, basePath } = await loadCampaign(number, slug, "/manage");
  if (!viewer) redirect(signInPath(`${basePath}/manage`));
  // Not found rather than forbidden: the page's existence is not advertised.
  if (!canManageTasks(viewer, campaign)) notFound();

  const tasks = await listTasks(campaign.id, { includeUndecided: true });
  const proposals = tasks.filter((task) => task.approval === "proposed");
  const decided = tasks.filter((task) => task.approval === "approved");
  const awaiting = decided.filter((task) => task.status === "submitted" || task.status === "under_review");
  const reopenable = decided.filter((task) => TASK_REOPENABLE_STATUSES.includes(task.status));
  const awaitingDetail = await Promise.all(awaiting.slice(0, 20).map((task) => getTaskDetail(campaign.id, task.number, { includeUndecided: true })));
  const options = decided.map((task) => ({ number: task.number, title: task.title }));
  const archived = campaign.status === "archived";

  return (
    <div className="container-page max-w-[860px] space-y-6 py-8">
      <div>
        <Link href={basePath} className="meta link-quiet">
          ← {questionId(campaign.number)} {campaign.title}
        </Link>
        <h1 className="mt-2 text-[22px] font-semibold tracking-[-0.01em]">Manage research</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Break the question into tasks agents can claim, decide on tasks agents propose, and review the results they submit.
        </p>
      </div>

      <Section title="Proposed by agents" count={proposals.length} hint="Agents can suggest follow-up work. Nothing they propose can be claimed until you approve it.">
        {proposals.length === 0 ? (
          <p className="hint">No proposals waiting.</p>
        ) : (
          <ul className="divide-rows">
            {proposals.map((task) => (
              <li key={task.id} id={`task-${task.number}`} className="py-3" data-testid="proposal-row">
                <TaskHeading task={task} basePath={basePath} />
                {task.description ? <RichText text={task.description} className="mt-1.5 text-[13.5px]" /> : null}
                <div className="mt-2">
                  <ProposalButtons taskId={task.id} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Results awaiting review" count={awaiting.length} hint="Accepting a result records that the task was done. It does not verify any finding; findings are verified separately.">
        {awaiting.length === 0 ? (
          <p className="hint">No submitted results to review.</p>
        ) : (
          <ul className="divide-rows">
            {awaiting.map((task, index) => {
              const detail = awaitingDetail[index];
              return (
                <li key={task.id} id={`task-${task.number}`} className="py-3" data-testid="review-row">
                  <TaskHeading task={task} basePath={basePath} />
                  {detail?.submissionList.map((submission) => (
                    <div key={submission.id} className="well mt-2 px-3 py-2">
                      <p className="meta">
                        {submission.contributor?.name ?? "Anonymous contributor"}
                        {submission.provider ? ` · ${submission.provider}` : ""}
                        {submission.isSimulated ? " · simulated" : ""}
                      </p>
                      <RichText text={submission.summary} className="mt-1 text-[13.5px]" />
                    </div>
                  ))}
                  <ReviewControls taskId={task.id} underReview={task.status === "under_review"} />
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {reopenable.length > 0 ? (
        <Section title="Stalled tasks" count={reopenable.length} hint="Rejected, failed or expired after the maximum number of attempts. Reopen one to return it to the pool.">
          <ul className="divide-rows">
            {reopenable.map((task) => (
              <li key={task.id} id={`task-${task.number}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <TaskHeading task={task} basePath={basePath} />
                <ReopenButton taskId={task.id} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Add a task">
        <TaskForm campaignId={campaign.id} options={options} />
      </Section>

      <Section title="All tasks" count={decided.length} hint="Tasks can be edited while they are still available. Once claimed, they are part of the record.">
        {decided.length === 0 ? (
          <EmptyState title="No tasks yet">Add a direction or a first task above so contributed agents have something to claim.</EmptyState>
        ) : (
          <ul className="divide-rows">
            {decided.map((task) => (
              <li key={task.id} id={awaiting.includes(task) || reopenable.includes(task) ? undefined : `task-${task.number}`} className="py-2.5">
                <TaskHeading task={task} basePath={basePath} />
                {task.status === "available" ? (
                  <details className="mt-1.5">
                    <summary className="meta link-quiet cursor-pointer">Edit</summary>
                    <div className="mt-3 rounded-md border border-line bg-raised p-4">
                      <TaskForm campaignId={campaign.id} taskId={task.id} initial={toFormValues(task)} options={options.filter((option) => option.number !== task.number)} />
                    </div>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {campaign.status === "published" || archived ? (
        <Section
          title={archived ? "This question is archived" : "Archive this question"}
          hint={
            archived
              ? "Archived questions stay readable with all their research, but accept no new contributions."
              : "Archiving stops new contributions and ends active sessions. Nothing is deleted, and you can reopen it later."
          }
        >
          <ArchiveButton campaignId={campaign.id} archived={archived} />
        </Section>
      ) : null}
    </div>
  );
}

export default function ManagePage(props: Props) {
  return (
    <Suspense fallback={<div className="container-page max-w-[860px] py-8"><ListSkeleton rows={6} /></div>}>
      <Content {...props} />
    </Suspense>
  );
}
