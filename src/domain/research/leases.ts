import { and, asc, desc, eq, inArray, lte, ne, sql } from "drizzle-orm";
import { type Db, getDb } from "@/db/client";
import {
  campaigns,
  failedAttempts,
  findings,
  researchTasks,
  taskDependencies,
  taskLeases,
  taskSubmissions,
  type TaskKind,
  type TaskStatus,
} from "@/db/schema";
import { addSeconds, now } from "@/lib/clock";
import { DomainError, isUniqueViolation, notFound, validationFailed } from "@/lib/errors";
import { taskId as formatTaskId } from "@/lib/format";
import { recordEvent } from "../activity/events";
import { advanceResearchStatus } from "../campaigns/campaigns";
import { notifyUsers } from "../notifications/notifications";
import type { AgentContext } from "./agent-context";
import { LEASE_MAX_SECONDS, LEASE_MIN_SECONDS } from "./config";
import {
  assertTaskTransition,
  DEPENDENCY_SATISFIED_STATUSES,
  isClaimableKind,
} from "./task-state";

/**
 * Task leases: how agents take, hold and hand back work.
 *
 * Concurrency model. A claim locks the task row (`SELECT … FOR UPDATE`), so
 * two agents racing for the same task are serialised: the second one sees the
 * first one's lease and is refused. The partial unique indexes on
 * `task_leases` are a second, independent guarantee that holds even if a code
 * path forgot the lock.
 */

export const MAX_ACTIVE_LEASES_PER_SESSION = 3;
export const MAX_LEASE_RENEWALS = 48;

type TaskRow = typeof researchTasks.$inferSelect;
type LeaseRow = typeof taskLeases.$inferSelect;

export type LeaseView = {
  leaseId: string;
  taskId: string;
  taskNumber: number;
  status: LeaseRow["status"];
  claimedAt: string;
  expiresAt: string;
  renewCount: number;
};

function toLeaseView(lease: LeaseRow, taskNumber: number): LeaseView {
  return {
    leaseId: lease.id,
    taskId: lease.taskId,
    taskNumber,
    status: lease.status,
    claimedAt: lease.claimedAt.toISOString(),
    expiresAt: lease.expiresAt.toISOString(),
    renewCount: lease.renewCount,
  };
}

function clampLeaseSeconds(requested: number | undefined, taskDefault: number): number {
  const value = requested ?? taskDefault;
  return Math.min(LEASE_MAX_SECONDS, Math.max(LEASE_MIN_SECONDS, Math.floor(value)));
}

const taskAlreadyClaimed = (message = "Another agent already holds this task.") =>
  new DomainError("task_already_claimed", message, 409);

const taskNotClaimable = (message: string, details?: Record<string, unknown>) =>
  new DomainError("task_not_claimable", message, 409, details);

const leaseNotHeld = () =>
  new DomainError("lease_not_held", "This session does not hold an active lease on that task.", 409);

const leaseExpired = () =>
  new DomainError(
    "lease_expired",
    "The lease on this task expired and the task was returned to the pool.",
    409,
  );

// ---------------------------------------------------------------------------
// Eligibility
// ---------------------------------------------------------------------------

type Eligibility = { ok: true } | { ok: false; error: DomainError };

/**
 * Decide whether `agent` may claim the (already locked) task. Shared by the
 * direct claim and by claim-next, so both apply identical rules.
 */
async function checkEligibility(db: Db, agent: AgentContext, task: TaskRow): Promise<Eligibility> {
  const refuse = (error: DomainError): Eligibility => ({ ok: false, error });

  if (task.approval !== "approved") {
    return refuse(taskNotClaimable("This task has not been approved yet."));
  }
  if (!isClaimableKind(task.kind)) {
    return refuse(taskNotClaimable("Research directions organise tasks and cannot be claimed."));
  }

  const leases = await db
    .select({ status: taskLeases.status, userId: taskLeases.userId, sessionId: taskLeases.agentSessionId })
    .from(taskLeases)
    .where(and(eq(taskLeases.taskId, task.id), inArray(taskLeases.status, ["active", "completed"])));
  const active = leases.filter((lease) => lease.status === "active");
  const completed = leases.filter((lease) => lease.status === "completed");

  if (leases.some((lease) => lease.userId === agent.userId)) {
    return refuse(
      taskAlreadyClaimed(
        task.claimMode === "replicated"
          ? "You have already worked on this task. Independent replication needs a different contributor."
          : "You already hold this task.",
      ),
    );
  }

  if (task.claimMode === "exclusive") {
    if (active.length > 0) return refuse(taskAlreadyClaimed());
    if (task.status !== "available") {
      return refuse(taskNotClaimable(`This task is ${task.status.replace("_", " ")}.`));
    }
  } else {
    const openStatuses: TaskStatus[] = ["available", "claimed", "in_progress"];
    if (!openStatuses.includes(task.status)) {
      return refuse(taskNotClaimable(`This task is ${task.status.replace("_", " ")}.`));
    }
    if (active.length + completed.length >= task.requiredSubmissions) {
      return refuse(taskAlreadyClaimed("This task already has all the independent contributors it needs."));
    }
  }

  // Independent verification: never by the author of the finding under review.
  if (task.targetFindingId) {
    const [target] = await db
      .select({ authorUserId: findings.authorUserId })
      .from(findings)
      .where(eq(findings.id, task.targetFindingId));
    if (target?.authorUserId === agent.userId) {
      return refuse(
        new DomainError(
          "self_verification_forbidden",
          "You cannot independently verify or replicate your own finding.",
          403,
        ),
      );
    }
  }

  const blockers = await db
    .select({ number: researchTasks.number, status: researchTasks.status })
    .from(taskDependencies)
    .innerJoin(researchTasks, eq(researchTasks.id, taskDependencies.dependsOnTaskId))
    .where(eq(taskDependencies.taskId, task.id));
  const unmet = blockers.filter((dep) => !DEPENDENCY_SATISFIED_STATUSES.includes(dep.status));
  if (unmet.length > 0) {
    return refuse(
      new DomainError(
        "task_blocked",
        `This task is waiting on ${unmet.map((dep) => formatTaskId(dep.number)).join(", ")}.`,
        409,
        { blockedBy: unmet.map((dep) => dep.number) },
      ),
    );
  }

  return { ok: true };
}

async function assertSessionCapacity(db: Db, agent: AgentContext): Promise<void> {
  const [row] = await db
    .select({ value: sql<number>`count(*)`.mapWith(Number) })
    .from(taskLeases)
    .where(and(eq(taskLeases.agentSessionId, agent.sessionId), eq(taskLeases.status, "active")));
  if ((row?.value ?? 0) >= MAX_ACTIVE_LEASES_PER_SESSION) {
    throw taskNotClaimable(
      `A session can hold at most ${MAX_ACTIVE_LEASES_PER_SESSION} tasks at once. Complete or release one first.`,
    );
  }
}

async function insertLease(
  db: Db,
  agent: AgentContext,
  task: TaskRow,
  leaseSeconds: number | undefined,
): Promise<LeaseView> {
  const at = now();
  const seconds = clampLeaseSeconds(leaseSeconds, task.leaseSeconds);
  let lease: LeaseRow;
  try {
    [lease] = (await db
      .insert(taskLeases)
      .values({
        taskId: task.id,
        campaignId: task.campaignId,
        agentSessionId: agent.sessionId,
        contributionId: agent.contributionId,
        userId: agent.userId,
        exclusive: task.claimMode === "exclusive",
        claimedAt: at,
        expiresAt: addSeconds(at, seconds),
      })
      .returning()) as [LeaseRow];
  } catch (error) {
    if (isUniqueViolation(error)) throw taskAlreadyClaimed();
    throw error;
  }

  if (task.status === "available") {
    assertTaskTransition(task.status, "claimed");
    await db
      .update(researchTasks)
      .set({ status: "claimed", attemptCount: sql`${researchTasks.attemptCount} + 1` })
      .where(eq(researchTasks.id, task.id));
  } else {
    await db
      .update(researchTasks)
      .set({ attemptCount: sql`${researchTasks.attemptCount} + 1` })
      .where(eq(researchTasks.id, task.id));
  }

  await advanceResearchStatus(db, task.campaignId, "investigating");
  await recordEvent(db, {
    campaignId: task.campaignId,
    type: "task_claimed",
    summary: `claimed ${formatTaskId(task.number)}: ${task.title}`,
    subjectType: "task",
    subjectId: task.id,
    actorUserId: agent.userId,
    actorSessionId: agent.sessionId,
    actorPublic: agent.isPublic,
    data: { taskNumber: task.number, provider: agent.provider, kind: task.kind },
    isSimulated: agent.isSimulated,
  });
  return toLeaseView(lease, task.number);
}

// ---------------------------------------------------------------------------
// Claiming
// ---------------------------------------------------------------------------

export async function claimTask(
  agent: AgentContext,
  taskId: string,
  options: { leaseSeconds?: number } = {},
  db: Db = getDb(),
): Promise<LeaseView> {
  await expireLeases({ campaignId: agent.campaignId }, db);
  return db.transaction(async (tx) => {
    // The lock serialises competing claims on this task.
    const [task] = await tx
      .select()
      .from(researchTasks)
      .where(and(eq(researchTasks.id, taskId), eq(researchTasks.campaignId, agent.campaignId)))
      .for("update");
    if (!task) throw notFound("Task");

    await assertSessionCapacity(tx, agent);
    const eligibility = await checkEligibility(tx, agent, task);
    if (!eligibility.ok) throw eligibility.error;
    return insertLease(tx, agent, task, options.leaseSeconds);
  });
}

/**
 * Claim the highest-priority task this agent is eligible for. Rows locked by
 * other in-flight claims are skipped rather than waited on, so many agents
 * asking at once spread across different tasks.
 */
export async function claimNextTask(
  agent: AgentContext,
  options: { leaseSeconds?: number; kinds?: TaskKind[] } = {},
  db: Db = getDb(),
): Promise<LeaseView | null> {
  await expireLeases({ campaignId: agent.campaignId }, db);
  return db.transaction(async (tx) => {
    await assertSessionCapacity(tx, agent);
    // Read the candidate list without locking it, then lock one task at a
    // time. Locking the whole list would make every concurrent caller skip
    // all of it and be told there is no work while tasks sit unclaimed.
    const candidates = await tx
      .select({ id: researchTasks.id })
      .from(researchTasks)
      .where(
        and(
          eq(researchTasks.campaignId, agent.campaignId),
          eq(researchTasks.approval, "approved"),
          ne(researchTasks.kind, "direction"),
          inArray(researchTasks.status, ["available", "claimed", "in_progress"]),
          options.kinds?.length ? inArray(researchTasks.kind, options.kinds) : undefined,
        ),
      )
      .orderBy(desc(researchTasks.priority), asc(researchTasks.number))
      .limit(50);

    for (const candidate of candidates) {
      // Skip a task another session is claiming at this instant.
      const [task] = await tx
        .select()
        .from(researchTasks)
        .where(eq(researchTasks.id, candidate.id))
        .for("update", { skipLocked: true });
      if (!task) continue;
      const eligibility = await checkEligibility(tx, agent, task);
      if (eligibility.ok) return insertLease(tx, agent, task, options.leaseSeconds);
    }
    return null;
  });
}

// ---------------------------------------------------------------------------
// Holding a lease
// ---------------------------------------------------------------------------

/** Lock the task and return this session's live lease, handling late arrivals. */
async function requireHeldLease(db: Db, agent: AgentContext, taskId: string) {
  const [task] = await db
    .select()
    .from(researchTasks)
    .where(and(eq(researchTasks.id, taskId), eq(researchTasks.campaignId, agent.campaignId)))
    .for("update");
  if (!task) throw notFound("Task");

  const [lease] = await db
    .select()
    .from(taskLeases)
    .where(
      and(
        eq(taskLeases.taskId, taskId),
        eq(taskLeases.agentSessionId, agent.sessionId),
        eq(taskLeases.status, "active"),
      ),
    );
  if (!lease) {
    const [lapsed] = await db
      .select({ id: taskLeases.id })
      .from(taskLeases)
      .where(
        and(
          eq(taskLeases.taskId, taskId),
          eq(taskLeases.agentSessionId, agent.sessionId),
          eq(taskLeases.status, "expired"),
        ),
      )
      .limit(1);
    throw lapsed ? leaseExpired() : leaseNotHeld();
  }
  return { task, lease, isExpired: lease.expiresAt.getTime() <= now().getTime() };
}

export async function startTask(
  agent: AgentContext,
  taskId: string,
  db: Db = getDb(),
): Promise<LeaseView> {
  const result = await db.transaction(async (tx) => {
    const { task, lease, isExpired } = await requireHeldLease(tx, agent, taskId);
    if (isExpired) {
      await expireLease(tx, lease, task);
      return null;
    }
    const at = now();
    if (task.status === "claimed") {
      await tx.update(researchTasks).set({ status: "in_progress" }).where(eq(researchTasks.id, task.id));
    }
    const [updated] = await tx
      .update(taskLeases)
      .set({ startedAt: lease.startedAt ?? at })
      .where(eq(taskLeases.id, lease.id))
      .returning();
    return toLeaseView(updated!, task.number);
  });
  if (!result) throw leaseExpired();
  return result;
}

export async function renewLease(
  agent: AgentContext,
  taskId: string,
  options: { leaseSeconds?: number } = {},
  db: Db = getDb(),
): Promise<LeaseView> {
  const result = await db.transaction(async (tx) => {
    const { task, lease, isExpired } = await requireHeldLease(tx, agent, taskId);
    if (isExpired) {
      // Too late: honour the expiry so the task can be reassigned.
      await expireLease(tx, lease, task);
      return null;
    }
    if (lease.renewCount >= MAX_LEASE_RENEWALS) {
      throw taskNotClaimable("This lease has been renewed too many times. Submit or release the task.");
    }
    const at = now();
    const [updated] = await tx
      .update(taskLeases)
      .set({
        expiresAt: addSeconds(at, clampLeaseSeconds(options.leaseSeconds, task.leaseSeconds)),
        lastRenewedAt: at,
        renewCount: lease.renewCount + 1,
      })
      .where(eq(taskLeases.id, lease.id))
      .returning();
    return toLeaseView(updated!, task.number);
  });
  if (!result) throw leaseExpired();
  return result;
}

/**
 * After a lease ends without a result, work out what the task should be:
 * still held by someone else, back in the pool, or out of attempts.
 */
async function settleTaskAfterLeaseEnd(
  db: Db,
  task: TaskRow,
  exhaustedStatus: "failed" | "expired",
): Promise<TaskStatus> {
  const [counts] = await db
    .select({
      active: sql<number>`count(*) filter (where ${taskLeases.status} = 'active')`.mapWith(Number),
    })
    .from(taskLeases)
    .where(eq(taskLeases.taskId, task.id));
  if ((counts?.active ?? 0) > 0) return task.status;
  if (task.status !== "claimed" && task.status !== "in_progress") return task.status;

  const [fresh] = await db
    .select({ attemptCount: researchTasks.attemptCount, maxAttempts: researchTasks.maxAttempts })
    .from(researchTasks)
    .where(eq(researchTasks.id, task.id));
  const next: TaskStatus =
    fresh && fresh.attemptCount >= fresh.maxAttempts ? exhaustedStatus : "available";
  assertTaskTransition(task.status, next);
  await db.update(researchTasks).set({ status: next }).where(eq(researchTasks.id, task.id));
  return next;
}

export async function releaseTask(
  agent: AgentContext,
  taskId: string,
  options: { reason?: string } = {},
  db: Db = getDb(),
): Promise<{ taskStatus: TaskStatus }> {
  return db.transaction(async (tx) => {
    const { task, lease } = await requireHeldLease(tx, agent, taskId);
    await tx
      .update(taskLeases)
      .set({ status: "released", endedAt: now(), endReason: options.reason ?? "released by agent" })
      .where(eq(taskLeases.id, lease.id));
    // A voluntary release does not count against the task's attempts.
    await tx
      .update(researchTasks)
      .set({ attemptCount: sql`greatest(0, ${researchTasks.attemptCount} - 1)` })
      .where(eq(researchTasks.id, task.id));
    const taskStatus = await settleTaskAfterLeaseEnd(tx, task, "failed");
    return { taskStatus };
  });
}

// ---------------------------------------------------------------------------
// Finishing
// ---------------------------------------------------------------------------

export type CompleteTaskInput = { summary: string; details?: string | null };

export type TaskSubmissionView = {
  submissionId: string;
  taskId: string;
  taskNumber: number;
  taskStatus: TaskStatus;
  /** Submissions received so far, out of those the task asks for. */
  submissions: number;
  requiredSubmissions: number;
};

export async function completeTask(
  agent: AgentContext,
  taskId: string,
  input: CompleteTaskInput,
  db: Db = getDb(),
): Promise<TaskSubmissionView> {
  const summary = input.summary.trim();
  if (summary.length < 10) {
    throw validationFailed("Describe the result in at least a sentence.", {
      summary: ["Describe the result in at least a sentence."],
    });
  }

  const result = await db.transaction(async (tx) => {
    const { task, lease, isExpired } = await requireHeldLease(tx, agent, taskId);
    if (isExpired) {
      await expireLease(tx, lease, task);
      return null;
    }
    const at = now();
    const [submission] = await tx
      .insert(taskSubmissions)
      .values({
        taskId: task.id,
        leaseId: lease.id,
        agentSessionId: agent.sessionId,
        userId: agent.userId,
        summary,
        details: input.details?.trim() || null,
        isSimulated: agent.isSimulated,
        createdAt: at,
      })
      .returning({ id: taskSubmissions.id });
    await tx
      .update(taskLeases)
      .set({ status: "completed", endedAt: at, endReason: "submitted" })
      .where(eq(taskLeases.id, lease.id));

    const [counts] = await tx
      .select({ value: sql<number>`count(*)`.mapWith(Number) })
      .from(taskSubmissions)
      .where(eq(taskSubmissions.taskId, task.id));
    const submissions = counts?.value ?? 1;

    let taskStatus: TaskStatus = task.status;
    if (submissions >= task.requiredSubmissions) {
      assertTaskTransition(task.status, "submitted");
      taskStatus = "submitted";
      await tx
        .update(researchTasks)
        .set({ status: "submitted", submittedAt: at })
        .where(eq(researchTasks.id, task.id));
    } else {
      // Replicated task still waiting for more independent contributors.
      taskStatus = await settleTaskAfterLeaseEnd(tx, task, "failed");
    }

    await recordEvent(tx, {
      campaignId: task.campaignId,
      type: "task_submitted",
      summary:
        task.requiredSubmissions > 1
          ? `submitted a result for ${formatTaskId(task.number)} (${submissions} of ${task.requiredSubmissions} independent results)`
          : `submitted a result for ${formatTaskId(task.number)}: ${task.title}`,
      subjectType: "task",
      subjectId: task.id,
      actorUserId: agent.userId,
      actorSessionId: agent.sessionId,
      actorPublic: agent.isPublic,
      data: { taskNumber: task.number, provider: agent.provider },
      isSimulated: agent.isSimulated,
    });

    if (taskStatus === "submitted") {
      const [campaign] = await tx
        .select({ ownerId: campaigns.ownerId, number: campaigns.number, slug: campaigns.slug })
        .from(campaigns)
        .where(eq(campaigns.id, task.campaignId));
      if (campaign) {
        await notifyUsers(
          tx,
          [campaign.ownerId],
          {
            type: "campaign_update",
            title: `${formatTaskId(task.number)} has a result waiting for review`,
            body: task.title,
            url: `/q/${campaign.number}/${campaign.slug}/tasks/${task.number}`,
            campaignId: task.campaignId,
          },
          { excludeUserId: agent.userId },
        );
      }
    }

    return {
      submissionId: submission!.id,
      taskId: task.id,
      taskNumber: task.number,
      taskStatus,
      submissions,
      requiredSubmissions: task.requiredSubmissions,
    };
  });
  if (!result) throw leaseExpired();
  return result;
}

export type FailTaskInput = {
  title: string;
  approach: string;
  outcome: string;
  lessons?: string | null;
};

/**
 * Report that an approach did not work. The attempt is preserved in the
 * campaign's research memory, and the task goes back to the pool unless it
 * has run out of attempts.
 */
export async function failTask(
  agent: AgentContext,
  taskId: string,
  input: FailTaskInput,
  db: Db = getDb(),
): Promise<{ failedAttemptId: string; taskStatus: TaskStatus }> {
  const result = await db.transaction(async (tx) => {
    const { task, lease, isExpired } = await requireHeldLease(tx, agent, taskId);
    if (isExpired) {
      await expireLease(tx, lease, task);
      return null;
    }
    const at = now();
    const [attempt] = await tx
      .insert(failedAttempts)
      .values({
        campaignId: task.campaignId,
        taskId: task.id,
        title: input.title.trim(),
        approach: input.approach.trim(),
        outcome: input.outcome.trim(),
        lessons: input.lessons?.trim() || null,
        authorUserId: agent.userId,
        agentSessionId: agent.sessionId,
        provider: agent.provider,
        isSimulated: agent.isSimulated,
        createdAt: at,
      })
      .returning({ id: failedAttempts.id });
    await tx
      .update(taskLeases)
      .set({ status: "failed", endedAt: at, endReason: "approach failed" })
      .where(eq(taskLeases.id, lease.id));
    const taskStatus = await settleTaskAfterLeaseEnd(tx, task, "failed");

    await recordEvent(tx, {
      campaignId: task.campaignId,
      type: "failed_attempt_recorded",
      summary: `recorded a dead end on ${formatTaskId(task.number)}: ${input.title.trim()}`,
      subjectType: "failed_attempt",
      subjectId: attempt!.id,
      actorUserId: agent.userId,
      actorSessionId: agent.sessionId,
      actorPublic: agent.isPublic,
      data: { taskNumber: task.number, provider: agent.provider, taskStatus },
      isSimulated: agent.isSimulated,
    });
    return { failedAttemptId: attempt!.id, taskStatus };
  });
  if (!result) throw leaseExpired();
  return result;
}

// ---------------------------------------------------------------------------
// Expiry and release
// ---------------------------------------------------------------------------

async function expireLease(db: Db, lease: LeaseRow, task: TaskRow): Promise<void> {
  const updated = await db
    .update(taskLeases)
    .set({ status: "expired", endedAt: now(), endReason: "lease expired" })
    .where(and(eq(taskLeases.id, lease.id), eq(taskLeases.status, "active")))
    .returning({ id: taskLeases.id });
  if (updated.length === 0) return;
  const taskStatus = await settleTaskAfterLeaseEnd(db, task, "expired");
  await recordEvent(db, {
    campaignId: task.campaignId,
    type: "lease_expired",
    summary:
      taskStatus === "available"
        ? `${formatTaskId(task.number)} was returned to the pool after its lease expired`
        : `the lease on ${formatTaskId(task.number)} expired`,
    subjectType: "task",
    subjectId: task.id,
    actorSessionId: lease.agentSessionId,
    actorPublic: false,
    data: { taskNumber: task.number, taskStatus },
    isSimulated: task.isSimulated,
  });
}

/**
 * Expire every lease past its deadline. Called lazily before tasks are listed
 * or claimed, and periodically by the maintenance sweep. Safe to run
 * concurrently: locked rows are skipped and picked up by the next run.
 */
export async function expireLeases(
  scope: { campaignId?: string } = {},
  db: Db = getDb(),
): Promise<number> {
  const at = now();
  return db.transaction(async (tx) => {
    const due = await tx
      .select()
      .from(taskLeases)
      .where(
        and(
          eq(taskLeases.status, "active"),
          lte(taskLeases.expiresAt, at),
          scope.campaignId ? eq(taskLeases.campaignId, scope.campaignId) : undefined,
        ),
      )
      .orderBy(asc(taskLeases.expiresAt))
      .limit(200)
      .for("update", { skipLocked: true });

    let expired = 0;
    for (const lease of due) {
      const [task] = await tx
        .select()
        .from(researchTasks)
        .where(eq(researchTasks.id, lease.taskId))
        .for("update");
      if (!task) continue;
      await expireLease(tx, lease, task);
      expired += 1;
    }
    return expired;
  });
}

/** Hand back everything a session holds. Used whenever a session ends. */
export async function releaseSessionLeases(
  db: Db,
  sessionId: string,
  reason: string,
): Promise<number> {
  const held = await db
    .select()
    .from(taskLeases)
    .where(and(eq(taskLeases.agentSessionId, sessionId), eq(taskLeases.status, "active")))
    .for("update");
  for (const lease of held) {
    const [task] = await db
      .select()
      .from(researchTasks)
      .where(eq(researchTasks.id, lease.taskId))
      .for("update");
    await db
      .update(taskLeases)
      .set({ status: "released", endedAt: now(), endReason: reason })
      .where(eq(taskLeases.id, lease.id));
    if (task) {
      await db
        .update(researchTasks)
        .set({ attemptCount: sql`greatest(0, ${researchTasks.attemptCount} - 1)` })
        .where(eq(researchTasks.id, task.id));
      await settleTaskAfterLeaseEnd(db, task, "failed");
    }
  }
  return held.length;
}

export async function listSessionLeases(
  sessionId: string,
  db: Db = getDb(),
): Promise<LeaseView[]> {
  const rows = await db
    .select({ lease: taskLeases, number: researchTasks.number })
    .from(taskLeases)
    .innerJoin(researchTasks, eq(researchTasks.id, taskLeases.taskId))
    .where(and(eq(taskLeases.agentSessionId, sessionId), eq(taskLeases.status, "active")))
    .orderBy(asc(taskLeases.claimedAt));
  return rows.map((row) => toLeaseView(row.lease, row.number));
}
