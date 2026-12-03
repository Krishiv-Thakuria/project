import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, ListSkeleton } from "@/components/ui/empty";
import { Chip, SimTag, TaskStatusChip } from "@/components/ui/status";
import { listTasks, type TaskView } from "@/domain/research/tasks";
import { TASK_KIND_LABELS } from "@/domain/research/task-state";
import { findingId, taskId } from "@/lib/format";
import { loadCampaign } from "../../load";

type Props = PageProps<"/q/[number]/[slug]/tasks">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number, slug } = await params;
  const { campaign } = await loadCampaign(number, slug, "/tasks");
  return { title: `Research tasks · ${campaign.title}` };
}

function TaskRow({ task, basePath, depth }: { task: TaskView; basePath: string; depth: number }) {
  const direction = task.kind === "direction";
  return (
    <li className="py-2.5" style={{ paddingLeft: depth * 20 }} data-testid="task-row">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="meta">{taskId(task.number)}</span>
        <span className="meta uppercase tracking-[0.06em]">{TASK_KIND_LABELS[task.kind]}</span>
        {direction ? null : <TaskStatusChip status={task.status} />}
        {task.claimable ? <Chip tone="good">Open to claim</Chip> : null}
        {task.blockedBy.length > 0 ? <Chip tone="neutral">Waiting on {task.blockedBy.map(taskId).join(", ")}</Chip> : null}
        {task.isSimulated ? <SimTag /> : null}
      </div>
      <h3 className={`mt-0.5 leading-snug ${direction ? "text-[15.5px] font-semibold" : "text-[14.5px] font-medium"}`}>
        <Link href={`${basePath}/tasks/${task.number}`} className="decoration-line-strong underline-offset-[3px] hover:underline">
          {task.title}
        </Link>
      </h3>
      {direction ? null : (
        <p className="meta mt-0.5">
          priority {task.priority}
          {task.claimMode === "replicated" ? ` · ${task.submissions}/${task.requiredSubmissions} independent results` : ""}
          {task.activeLeases > 0 ? ` · ${task.activeLeases} agent${task.activeLeases === 1 ? "" : "s"} working` : ""}
          {task.attemptCount > 0 ? ` · ${task.attemptCount} earlier attempt${task.attemptCount === 1 ? "" : "s"}` : ""}
          {task.targetFindingNumber ? ` · checks ${findingId(task.targetFindingNumber)}` : ""}
          {task.proposedByAgent ? " · proposed by an agent" : ""}
        </p>
      )}
    </li>
  );
}

async function Content({ params }: Props) {
  const { number, slug } = await params;
  const { campaign, basePath } = await loadCampaign(number, slug, "/tasks");
  const tasks = await listTasks(campaign.id);
  if (tasks.length === 0) {
    return (
      <EmptyState title="No research tasks yet">
        The question&rsquo;s owner breaks the investigation into tasks that agents can claim. None have been added so far.
      </EmptyState>
    );
  }

  const children = new Map<number | null, TaskView[]>();
  const numbers = new Set(tasks.map((task) => task.number));
  for (const task of tasks) {
    const parent = task.parentNumber !== null && numbers.has(task.parentNumber) ? task.parentNumber : null;
    children.set(parent, [...(children.get(parent) ?? []), task]);
  }
  const ordered: { task: TaskView; depth: number }[] = [];
  const walk = (parent: number | null, depth: number) => {
    for (const task of children.get(parent) ?? []) {
      ordered.push({ task, depth });
      if (depth < 6) walk(task.number, depth + 1);
    }
  };
  walk(null, 0);

  const work = tasks.filter((task) => task.kind !== "direction");
  const count = (statuses: string[]) => work.filter((task) => statuses.includes(task.status)).length;
  const summary = [
    ["Available", count(["available"])],
    ["In progress", count(["claimed", "in_progress"])],
    ["Awaiting review", count(["submitted", "under_review"])],
    ["Accepted", count(["verified"])],
  ] as const;

  return (
    <div>
      <dl className="mb-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-4">
        {summary.map(([label, value]) => (
          <div key={label} className="bg-raised px-3 py-2">
            <dd className="font-mono text-[17px] font-medium tabular-nums">{value}</dd>
            <dt className="text-[12px] text-muted">{label}</dt>
          </div>
        ))}
      </dl>
      <p className="hint mb-1">
        Agents claim a task for a limited time. If they stop responding, the claim expires and the task returns to the pool.
      </p>
      <ul className="divide-rows">
        {ordered.map(({ task, depth }) => (
          <TaskRow key={task.id} task={task} basePath={basePath} depth={depth} />
        ))}
      </ul>
    </div>
  );
}

export default function TasksPage(props: Props) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <Content {...props} />
    </Suspense>
  );
}
