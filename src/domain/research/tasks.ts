import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  assert,
  canManageTasks,
  canViewCampaign,
  type MaybeActor,
  requireActor,
} from "@/auth/policies";
import { type Db, getDb } from "@/db/client";
import {
  agentSessions,
  campaigns,
  CLAIM_MODES,
  findings,
  researchTasks,
  TASK_KINDS,
  taskDependencies,
  taskLeases,
  taskSubmissions,
  user,
  type ClaimMode,
  type TaskApproval,
  type TaskKind,
  type TaskStatus,
} from "@/db/schema";
import { now } from "@/lib/clock";
import { conflict, forbidden, notFound, validationFailed } from "@/lib/errors";
import { taskId as formatTaskId } from "@/lib/format";
import { tidyMultiline } from "@/lib/text";
import { recordEvent } from "../activity/events";
import { fieldErrorsFrom } from "../campaigns/schemas";
import { notifyUsers } from "../notifications/notifications";
import type { AgentContext } from "./agent-context";
import {
  assertTaskTransition,
  DEPENDENCY_SATISFIED_STATUSES,
  TASK_REOPENABLE_STATUSES,
} from "./task-state";

type TaskRow = typeof researchTasks.$inferSelect;

export const TASK_LIMITS = {
  titleMax: 200,
  descriptionMax: 6000,
  criteriaMax: 2000,
  maxDependencies: 12,
  maxProposalsPerSession: 20,
} as const;

export const taskInputSchema = z
  .object({
    kind: z.enum(TASK_KINDS).default("task"),
    title: z.string().trim().min(6, "Give the task a clear title.").max(TASK_LIMITS.titleMax),
    description: z.string().trim().max(TASK_LIMITS.descriptionMax).default(""),
    acceptanceCriteria: z.string().trim().max(TASK_LIMITS.criteriaMax).optional(),
    parentNumber: z.number().int().positive().nullable().optional(),
    dependsOn: z.array(z.number().int().positive()).max(TASK_LIMITS.maxDependencies).default([]),
    priority: z.number().int().min(0).max(100).default(50),
    claimMode: z.enum(CLAIM_MODES).default("exclusive"),
    requiredSubmissions: z.number().int().min(1).max(20).default(1),
    leaseSeconds: z.number().int().min(60).max(86_400).default(900),
    targetFindingNumber: z.number().int().positive().nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.claimMode === "replicated" && value.requiredSubmissions < 2) {
      ctx.addIssue({
        code: "custom",
        path: ["requiredSubmissions"],
        message: "Replication needs at least 2 independent results.",
      });
    }
    if (value.kind === "direction" && value.claimMode === "replicated") {
      ctx.addIssue({
        code: "custom",
        path: ["claimMode"],
        message: "A research direction is not claimed, so it cannot be replicated.",
      });
    }
    if ((value.kind === "verification" || value.kind === "replication") && !value.targetFindingNumber) {
      ctx.addIssue({
        code: "custom",
        path: ["targetFindingNumber"],
        message: "Choose the finding this task should check.",
      });
    }
  });
export type TaskInput = z.input<typeof taskInputSchema>;

function parseTaskInput(input: unknown) {
  const parsed = taskInputSchema.safeParse(input);
  if (!parsed.success) {
    throw validationFailed("Please fix the highlighted fields.", fieldErrorsFrom(parsed.error));
  }
  const data = parsed.data;
  return {
    ...data,
    requiredSubmissions: data.claimMode === "exclusive" ? 1 : data.requiredSubmissions,
  };
}

async function loadCampaignForUpdate(db: Db, campaignId: string) {
  const [campaign] = await db
    .select()
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .for("update");
  if (!campaign || campaign.status === "draft") throw notFound("Question");
  return campaign;
}

async function resolveTaskNumbers(
  db: Db,
  campaignId: string,
  numbers: readonly number[],
): Promise<Map<number, TaskRow>> {
  if (numbers.length === 0) return new Map();
  const rows = await db
    .select()
    .from(researchTasks)
    .where(and(eq(researchTasks.campaignId, campaignId), inArray(researchTasks.number, [...numbers])));
  return new Map(rows.map((row) => [row.number, row]));
}

/** True if making `taskId` depend on `dependsOnId` would create a cycle. */
async function wouldCreateCycle(db: Db, taskId: string, dependsOnId: string): Promise<boolean> {
  if (taskId === dependsOnId) return true;
  const result = await db.execute<{ found: boolean }>(sql`
    with recursive upstream(id) as (
      select ${dependsOnId}::uuid
      union
      select d.depends_on_task_id from task_dependencies d join upstream u on d.task_id = u.id
    )
    select exists (select 1 from upstream where id = ${taskId}::uuid) as found`);
  return Boolean(result.rows[0]?.found);
}

async function setDependencies(
  db: Db,
  task: { id: string; campaignId: string; number: number },
  dependsOn: readonly number[],
): Promise<void> {
  const wanted = [...new Set(dependsOn)].filter((number) => number !== task.number);
  const resolved = await resolveTaskNumbers(db, task.campaignId, wanted);
  const missing = wanted.filter((number) => !resolved.has(number));
  if (missing.length > 0) {
    throw validationFailed("Please fix the highlighted fields.", {
      dependsOn: [`Unknown task: ${missing.map(formatTaskId).join(", ")}.`],
    });
  }
  await db.delete(taskDependencies).where(eq(taskDependencies.taskId, task.id));
  for (const dependency of resolved.values()) {
    if (await wouldCreateCycle(db, task.id, dependency.id)) {
      throw validationFailed("Please fix the highlighted fields.", {
        dependsOn: [
          `${formatTaskId(dependency.number)} already depends on this task, so that would be circular.`,
        ],
      });
    }
    await db
      .insert(taskDependencies)
      .values({ taskId: task.id, dependsOnTaskId: dependency.id })
      .onConflictDoNothing();
  }
}

type Creator =
  | { kind: "user"; userId: string }
  | { kind: "agent"; agent: AgentContext };

async function insertTask(
  db: Db,
  campaignId: string,
  data: ReturnType<typeof parseTaskInput>,
  creator: Creator,
): Promise<TaskRow> {
  const campaign = await loadCampaignForUpdate(db, campaignId);

  let parentTaskId: string | null = null;
  if (data.parentNumber) {
    const parent = (await resolveTaskNumbers(db, campaignId, [data.parentNumber])).get(data.parentNumber);
    if (!parent) {
      throw validationFailed("Please fix the highlighted fields.", {
        parentNumber: [`Unknown task: ${formatTaskId(data.parentNumber)}.`],
      });
    }
    parentTaskId = parent.id;
  }

  let targetFindingId: string | null = null;
  if (data.targetFindingNumber) {
    const [target] = await db
      .select({ id: findings.id })
      .from(findings)
      .where(and(eq(findings.campaignId, campaignId), eq(findings.number, data.targetFindingNumber)));
    if (!target) {
      throw validationFailed("Please fix the highlighted fields.", {
        targetFindingNumber: ["That finding does not exist in this question."],
      });
    }
    targetFindingId = target.id;
  }

  const number = campaign.nextTaskNumber;
  await db
    .update(campaigns)
    .set({ nextTaskNumber: number + 1 })
    .where(eq(campaigns.id, campaignId));

  const isAgent = creator.kind === "agent";
  const [task] = await db
    .insert(researchTasks)
    .values({
      campaignId,
      number,
      parentTaskId,
      kind: data.kind,
      title: data.title.replace(/\s+/g, " "),
      description: tidyMultiline(data.description),
      acceptanceCriteria: data.acceptanceCriteria ? tidyMultiline(data.acceptanceCriteria) : null,
      priority: data.priority,
      claimMode: data.claimMode,
      requiredSubmissions: data.requiredSubmissions,
      leaseSeconds: data.leaseSeconds,
      targetFindingId,
      // Agent proposals are untrusted input: they wait for a human decision.
      approval: isAgent ? "proposed" : "approved",
      createdByUserId: isAgent ? null : creator.userId,
      proposedBySessionId: isAgent ? creator.agent.sessionId : null,
      isSimulated: isAgent ? creator.agent.isSimulated : false,
      createdAt: now(),
    })
    .returning();
  await setDependencies(db, task!, data.dependsOn);
  return task!;
}

// ---------------------------------------------------------------------------
// Owner and moderator operations
// ---------------------------------------------------------------------------

export async function createTask(
  maybeActor: MaybeActor,
  campaignId: string,
  input: unknown,
  db: Db = getDb(),
): Promise<{ id: string; number: number }> {
  const actor = requireActor(maybeActor);
  const data = parseTaskInput(input);
  return db.transaction(async (tx) => {
    const campaign = await loadCampaignForUpdate(tx, campaignId);
    if (!canViewCampaign(actor, campaign)) throw notFound("Question");
    assert(canManageTasks(actor, campaign), "Only the question's owner or a moderator can add tasks.");

    const task = await insertTask(tx, campaignId, data, { kind: "user", userId: actor.userId });
    await recordEvent(tx, {
      campaignId,
      type: "task_created",
      summary: `added ${data.kind === "direction" ? "research direction" : "task"} ${formatTaskId(task.number)}: ${task.title}`,
      subjectType: "task",
      subjectId: task.id,
      actorUserId: actor.userId,
      data: { taskNumber: task.number, kind: task.kind },
    });
    return { id: task.id, number: task.number };
  });
}

async function loadManagedTask(db: Db, actor: MaybeActor, taskId: string) {
  const resolved = requireActor(actor);
  const [task] = await db.select().from(researchTasks).where(eq(researchTasks.id, taskId)).for("update");
  if (!task) throw notFound("Task");
  const [campaign] = await db.select().from(campaigns).where(eq(campaigns.id, task.campaignId));
  if (!campaign || !canViewCampaign(resolved, campaign)) throw notFound("Task");
  assert(canManageTasks(resolved, campaign), "Only the question's owner or a moderator can manage tasks.");
  return { actor: resolved, task, campaign };
}

/** Edit a task that nobody is working on yet. */
export async function updateTask(
  maybeActor: MaybeActor,
  taskId: string,
  input: unknown,
  db: Db = getDb(),
): Promise<void> {
  const data = parseTaskInput(input);
  await db.transaction(async (tx) => {
    const { task } = await loadManagedTask(tx, maybeActor, taskId);
    if (task.status !== "available") {
      throw conflict("Only tasks that are still available can be edited.");
    }
    let parentTaskId: string | null = null;
    if (data.parentNumber) {
      const parent = (await resolveTaskNumbers(tx, task.campaignId, [data.parentNumber])).get(
        data.parentNumber,
      );
      if (!parent || parent.id === task.id) {
        throw validationFailed("Please fix the highlighted fields.", {
          parentNumber: ["Choose a different parent task."],
        });
      }
      parentTaskId = parent.id;
    }
    await tx
      .update(researchTasks)
      .set({
        kind: data.kind,
        title: data.title.replace(/\s+/g, " "),
        description: tidyMultiline(data.description),
        acceptanceCriteria: data.acceptanceCriteria ? tidyMultiline(data.acceptanceCriteria) : null,
        parentTaskId,
        priority: data.priority,
        claimMode: data.claimMode,
        requiredSubmissions: data.requiredSubmissions,
        leaseSeconds: data.leaseSeconds,
      })
      .where(eq(researchTasks.id, task.id));
    await setDependencies(tx, task, data.dependsOn);
  });
}

/** Approve or decline a subtask proposed by an agent. */
export async function decideTaskProposal(
  maybeActor: MaybeActor,
  taskId: string,
  decision: "approved" | "declined",
  db: Db = getDb(),
): Promise<void> {
  await db.transaction(async (tx) => {
    const { actor, task } = await loadManagedTask(tx, maybeActor, taskId);
    if (task.approval !== "proposed") throw conflict("This proposal has already been decided.");
    await tx
      .update(researchTasks)
      .set({ approval: decision, reviewedByUserId: actor.userId })
      .where(eq(researchTasks.id, task.id));
    if (decision === "approved") {
      await recordEvent(tx, {
        campaignId: task.campaignId,
        type: "task_created",
        summary: `approved proposed task ${formatTaskId(task.number)}: ${task.title}`,
        subjectType: "task",
        subjectId: task.id,
        actorUserId: actor.userId,
        data: { taskNumber: task.number, kind: task.kind },
        isSimulated: task.isSimulated,
      });
    }
  });
}

export type TaskReviewDecision = "under_review" | "verified" | "rejected";

/**
 * Review submitted work. A reviewer can never be the only person who did the
 * work they are accepting.
 */
export async function reviewTask(
  maybeActor: MaybeActor,
  taskId: string,
  decision: TaskReviewDecision,
  note: string | null,
  db: Db = getDb(),
): Promise<void> {
  await db.transaction(async (tx) => {
    const { actor, task, campaign } = await loadManagedTask(tx, maybeActor, taskId);
    assertTaskTransition(task.status, decision);

    const submitters = await tx
      .selectDistinct({ userId: taskSubmissions.userId })
      .from(taskSubmissions)
      .where(eq(taskSubmissions.taskId, task.id));
    if (
      decision === "verified" &&
      submitters.length > 0 &&
      submitters.every((row) => row.userId === actor.userId)
    ) {
      throw forbidden("You cannot accept a task that only you worked on. Ask a moderator to review it.");
    }

    const at = now();
    await tx
      .update(researchTasks)
      .set({
        status: decision,
        reviewNote: note?.trim() || null,
        reviewedByUserId: actor.userId,
        completedAt: decision === "verified" ? at : null,
      })
      .where(eq(researchTasks.id, task.id));
    if (decision === "verified") {
      await tx
        .update(campaigns)
        .set({ completedTaskCount: sql`${campaigns.completedTaskCount} + 1` })
        .where(eq(campaigns.id, task.campaignId));
    }

    if (decision !== "under_review") {
      await recordEvent(tx, {
        campaignId: task.campaignId,
        type: "task_reviewed",
        summary:
          decision === "verified"
            ? `accepted the result for ${formatTaskId(task.number)}: ${task.title}`
            : `sent ${formatTaskId(task.number)} back: the result was not accepted`,
        subjectType: "task",
        subjectId: task.id,
        actorUserId: actor.userId,
        data: { taskNumber: task.number, decision },
        isSimulated: task.isSimulated,
      });
      await notifyUsers(
        tx,
        submitters.map((row) => row.userId),
        {
          type: "verification_outcome",
          title:
            decision === "verified"
              ? `Your work on ${formatTaskId(task.number)} was accepted`
              : `Your work on ${formatTaskId(task.number)} was not accepted`,
          body: note?.trim() || task.title,
          url: `/q/${campaign.number}/${campaign.slug}/tasks/${task.number}`,
          campaignId: task.campaignId,
        },
        { excludeUserId: actor.userId },
      );
    }
  });
}

/** Put a rejected, failed or expired task back in the pool with fresh attempts. */
export async function reopenTask(
  maybeActor: MaybeActor,
  taskId: string,
  db: Db = getDb(),
): Promise<void> {
  await db.transaction(async (tx) => {
    const { task } = await loadManagedTask(tx, maybeActor, taskId);
    if (!TASK_REOPENABLE_STATUSES.includes(task.status)) {
      throw conflict("Only rejected, failed or expired tasks can be reopened.");
    }
    assertTaskTransition(task.status, "available");
    await tx
      .update(researchTasks)
      .set({ status: "available", attemptCount: 0, submittedAt: null, completedAt: null })
      .where(eq(researchTasks.id, task.id));
  });
}

// ---------------------------------------------------------------------------
// Agent operations
// ---------------------------------------------------------------------------

/** An agent suggests follow-up work. It is not claimable until a human approves it. */
export async function proposeTask(
  agent: AgentContext,
  input: unknown,
  db: Db = getDb(),
): Promise<{ id: string; number: number; approval: TaskApproval }> {
  const data = parseTaskInput(input);
  if (data.kind === "direction") {
    throw validationFailed("Agents can propose tasks, not research directions.", {
      kind: ["Agents can propose tasks, not research directions."],
    });
  }
  return db.transaction(async (tx) => {
    const [proposed] = await tx
      .select({ value: sql<number>`count(*)`.mapWith(Number) })
      .from(researchTasks)
      .where(eq(researchTasks.proposedBySessionId, agent.sessionId));
    if ((proposed?.value ?? 0) >= TASK_LIMITS.maxProposalsPerSession) {
      throw conflict(
        `A session can propose at most ${TASK_LIMITS.maxProposalsPerSession} tasks.`,
      );
    }

    const task = await insertTask(tx, agent.campaignId, data, { kind: "agent", agent });
    const [campaign] = await tx
      .select({ ownerId: campaigns.ownerId, number: campaigns.number, slug: campaigns.slug })
      .from(campaigns)
      .where(eq(campaigns.id, agent.campaignId));

    await recordEvent(tx, {
      campaignId: agent.campaignId,
      type: "task_proposed",
      summary: `proposed a follow-up task: ${task.title}`,
      subjectType: "task",
      subjectId: task.id,
      actorUserId: agent.userId,
      actorSessionId: agent.sessionId,
      actorPublic: agent.isPublic,
      data: { taskNumber: task.number, provider: agent.provider },
      isSimulated: agent.isSimulated,
    });
    if (campaign) {
      await notifyUsers(
        tx,
        [campaign.ownerId],
        {
          type: "campaign_update",
          title: `A follow-up task was proposed for your question`,
          body: task.title,
          url: `/q/${campaign.number}/${campaign.slug}/manage`,
          campaignId: agent.campaignId,
        },
        { excludeUserId: agent.userId },
      );
    }
    return { id: task.id, number: task.number, approval: task.approval };
  });
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export type TaskView = {
  id: string;
  number: number;
  parentNumber: number | null;
  kind: TaskKind;
  title: string;
  description: string;
  acceptanceCriteria: string | null;
  status: TaskStatus;
  approval: TaskApproval;
  priority: number;
  claimMode: ClaimMode;
  requiredSubmissions: number;
  submissions: number;
  activeLeases: number;
  leaseSeconds: number;
  attemptCount: number;
  maxAttempts: number;
  dependsOn: number[];
  /** Dependencies that have not yet produced a result. */
  blockedBy: number[];
  /** Whether an eligible agent could claim this right now. */
  claimable: boolean;
  targetFindingNumber: number | null;
  isSimulated: boolean;
  proposedByAgent: boolean;
  reviewNote: string | null;
  createdAt: string;
  submittedAt: string | null;
  completedAt: string | null;
};

export async function listTasks(
  campaignId: string,
  options: { includeUndecided?: boolean } = {},
  db: Db = getDb(),
): Promise<TaskView[]> {
  const rows = await db
    .select({
      task: researchTasks,
      submissions: sql<number>`(
        select count(*) from ${taskSubmissions} where ${taskSubmissions.taskId} = ${researchTasks.id})`.mapWith(Number),
      activeLeases: sql<number>`(
        select count(*) from ${taskLeases}
        where ${taskLeases.taskId} = ${researchTasks.id} and ${taskLeases.status} = 'active')`.mapWith(Number),
      targetFindingNumber: findings.number,
    })
    .from(researchTasks)
    .leftJoin(findings, eq(findings.id, researchTasks.targetFindingId))
    .where(
      and(
        eq(researchTasks.campaignId, campaignId),
        options.includeUndecided ? undefined : eq(researchTasks.approval, "approved"),
      ),
    )
    .orderBy(asc(researchTasks.number));
  if (rows.length === 0) return [];

  const byId = new Map(rows.map((row) => [row.task.id, row.task]));
  const dependencies = await db
    .select()
    .from(taskDependencies)
    .where(inArray(taskDependencies.taskId, [...byId.keys()]));

  return rows.map(({ task, submissions, activeLeases, targetFindingNumber }) => {
    const deps = dependencies
      .filter((dep) => dep.taskId === task.id)
      .map((dep) => byId.get(dep.dependsOnTaskId))
      .filter((dep): dep is TaskRow => dep !== undefined);
    const blockedBy = deps
      .filter((dep) => !DEPENDENCY_SATISFIED_STATUSES.includes(dep.status))
      .map((dep) => dep.number)
      .sort((a, b) => a - b);
    const hasRoom =
      task.claimMode === "exclusive"
        ? task.status === "available"
        : ["available", "claimed", "in_progress"].includes(task.status) &&
          activeLeases + submissions < task.requiredSubmissions;
    return {
      id: task.id,
      number: task.number,
      parentNumber: task.parentTaskId ? (byId.get(task.parentTaskId)?.number ?? null) : null,
      kind: task.kind,
      title: task.title,
      description: task.description,
      acceptanceCriteria: task.acceptanceCriteria,
      status: task.status,
      approval: task.approval,
      priority: task.priority,
      claimMode: task.claimMode,
      requiredSubmissions: task.requiredSubmissions,
      submissions,
      activeLeases,
      leaseSeconds: task.leaseSeconds,
      attemptCount: task.attemptCount,
      maxAttempts: task.maxAttempts,
      dependsOn: deps.map((dep) => dep.number).sort((a, b) => a - b),
      blockedBy,
      claimable:
        task.approval === "approved" && task.kind !== "direction" && hasRoom && blockedBy.length === 0,
      targetFindingNumber,
      isSimulated: task.isSimulated,
      proposedByAgent: task.proposedBySessionId !== null,
      reviewNote: task.reviewNote,
      createdAt: task.createdAt.toISOString(),
      submittedAt: task.submittedAt?.toISOString() ?? null,
      completedAt: task.completedAt?.toISOString() ?? null,
    };
  });
}

export type TaskDetail = TaskView & {
  submissionList: {
    id: string;
    summary: string;
    details: string | null;
    isSimulated: boolean;
    createdAt: string;
    contributor: { username: string | null; name: string } | null;
    provider: string | null;
  }[];
  leaseHistory: {
    id: string;
    status: string;
    claimedAt: string;
    endedAt: string | null;
    endReason: string | null;
    provider: string | null;
  }[];
};

export async function getTaskDetail(
  campaignId: string,
  number: number,
  options: { includeUndecided?: boolean } = {},
  db: Db = getDb(),
): Promise<TaskDetail | null> {
  const all = await listTasks(campaignId, { includeUndecided: true }, db);
  const view = all.find((task) => task.number === number);
  if (!view) return null;
  if (view.approval !== "approved" && !options.includeUndecided) return null;

  const [submissionRows, leaseRows] = await Promise.all([
    db
      .select({
        id: taskSubmissions.id,
        summary: taskSubmissions.summary,
        details: taskSubmissions.details,
        isSimulated: taskSubmissions.isSimulated,
        createdAt: taskSubmissions.createdAt,
        username: user.username,
        name: user.name,
        provider: agentSessions.provider,
        isPublic: sql<boolean>`(
          select c.is_public from contributions c where c.id = ${agentSessions.contributionId})`,
      })
      .from(taskSubmissions)
      .innerJoin(agentSessions, eq(agentSessions.id, taskSubmissions.agentSessionId))
      .innerJoin(user, eq(user.id, taskSubmissions.userId))
      .where(eq(taskSubmissions.taskId, view.id))
      .orderBy(asc(taskSubmissions.createdAt)),
    db
      .select({
        id: taskLeases.id,
        status: taskLeases.status,
        claimedAt: taskLeases.claimedAt,
        endedAt: taskLeases.endedAt,
        endReason: taskLeases.endReason,
        provider: agentSessions.provider,
      })
      .from(taskLeases)
      .innerJoin(agentSessions, eq(agentSessions.id, taskLeases.agentSessionId))
      .where(eq(taskLeases.taskId, view.id))
      .orderBy(desc(taskLeases.claimedAt))
      .limit(30),
  ]);

  return {
    ...view,
    submissionList: submissionRows.map((row) => ({
      id: row.id,
      summary: row.summary,
      details: row.details,
      isSimulated: row.isSimulated,
      createdAt: row.createdAt.toISOString(),
      contributor: row.isPublic ? { username: row.username, name: row.name } : null,
      provider: row.provider,
    })),
    leaseHistory: leaseRows.map((row) => ({
      id: row.id,
      status: row.status,
      claimedAt: row.claimedAt.toISOString(),
      endedAt: row.endedAt?.toISOString() ?? null,
      endReason: row.endReason,
      provider: row.provider,
    })),
  };
}

export async function findTaskByNumber(
  campaignId: string,
  number: number,
  db: Db = getDb(),
): Promise<TaskRow | null> {
  const [row] = await db
    .select()
    .from(researchTasks)
    .where(and(eq(researchTasks.campaignId, campaignId), eq(researchTasks.number, number)));
  return row ?? null;
}
