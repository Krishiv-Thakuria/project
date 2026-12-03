import { and, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { type Db, getDb } from "@/db/client";
import {
  agentSessions,
  apiCredentials,
  campaigns,
  contributions,
  usageEvents,
  type AgentSessionStatus,
  type ContributionStatus,
  type UsageMetric,
  type UsageProvenance,
  type UsageUnit,
} from "@/db/schema";
import { addSeconds, now } from "@/lib/clock";
import { isSimulatorEnabled } from "@/lib/env";
import { conflict, DomainError, isUniqueViolation, notFound, validationFailed } from "@/lib/errors";
import { getProvider } from "@/integration/providers/registry";
import { recordEvent } from "../activity/events";
import { advanceResearchStatus } from "../campaigns/campaigns";
import type { AgentContext } from "../research/agent-context";
import { HEARTBEAT_INTERVAL_SECONDS, SESSION_TIMEOUT_SECONDS } from "../research/config";
import { releaseSessionLeases } from "../research/leases";
import { announceGoalReached, transitionContribution } from "./contributions";
import { assertSessionTransition, CONNECTABLE_STATUSES, LIVE_SESSION_STATUSES } from "./state";

export type SessionRow = typeof agentSessions.$inferSelect;

export type RegisterSessionInput = {
  contributionId: string;
  agentLabel?: string | null;
  agentVersion?: string | null;
  /** Declares a development simulator session. Refused in production. */
  simulated?: boolean;
};

/**
 * Connect an agent to a contribution. This is the only path by which a
 * contribution becomes `active`. Runs inside the caller's transaction so the
 * credential exchange and the session are created atomically.
 */
export async function registerAgentSession(db: Db, input: RegisterSessionInput): Promise<SessionRow> {
  const [contribution] = await db
    .select()
    .from(contributions)
    .where(eq(contributions.id, input.contributionId))
    .for("update");
  if (!contribution) throw notFound("Contribution");
  if (!CONNECTABLE_STATUSES.includes(contribution.status)) {
    throw conflict(
      contribution.status === "active"
        ? "An agent is already connected to this contribution."
        : `This contribution is ${contribution.status} and cannot accept an agent.`,
    );
  }

  const simulated = contribution.isSimulated || input.simulated === true;
  if (simulated && !isSimulatorEnabled()) {
    throw new DomainError(
      "simulator_disabled",
      "Simulated agent sessions are only available in development.",
      403,
    );
  }

  const [campaign] = await db
    .select({ status: campaigns.status })
    .from(campaigns)
    .where(eq(campaigns.id, contribution.campaignId));
  if (campaign?.status !== "published") {
    throw new DomainError(
      "campaign_unavailable",
      "This question is not accepting research right now.",
      403,
    );
  }

  const adapter = getProvider(contribution.provider);
  const at = now();
  let session: SessionRow;
  try {
    [session] = (await db
      .insert(agentSessions)
      .values({
        contributionId: contribution.id,
        campaignId: contribution.campaignId,
        userId: contribution.userId,
        provider: contribution.provider,
        agentLabel: input.agentLabel?.trim().slice(0, 120) || null,
        agentVersion: input.agentVersion?.trim().slice(0, 60) || null,
        capabilities: { ...(adapter?.capabilities ?? {}) },
        isSimulated: simulated,
        lastHeartbeatAt: at,
        startedAt: at,
      })
      .returning()) as [SessionRow];
  } catch (error) {
    if (isUniqueViolation(error, "agent_sessions_one_live_key")) {
      throw conflict("An agent is already connected to this contribution.");
    }
    throw error;
  }

  if (simulated && !contribution.isSimulated) {
    await db.update(contributions).set({ isSimulated: true }).where(eq(contributions.id, contribution.id));
  }
  await transitionContribution(db, contribution.id, "active", { sessionId: session.id });
  await advanceResearchStatus(db, contribution.campaignId, "investigating");
  await recordEvent(db, {
    campaignId: contribution.campaignId,
    type: "session_started",
    summary: `started a ${adapter?.displayName ?? contribution.provider} research session`,
    subjectType: "session",
    subjectId: session.id,
    actorUserId: contribution.userId,
    actorSessionId: session.id,
    actorPublic: contribution.isPublic,
    data: { provider: contribution.provider },
    isSimulated: simulated,
  });
  return session;
}

const END_SUMMARY: Record<"completed" | "cancelled" | "failed" | "expired", string> = {
  completed: "finished a research session",
  cancelled: "ended a research session early",
  failed: "had a research session fail",
  expired: "lost connection to a research session",
};

/** Contribution state that follows from how a session ended. */
const CONTRIBUTION_AFTER_SESSION: Record<
  "completed" | "cancelled" | "failed" | "expired",
  ContributionStatus
> = {
  completed: "completed",
  cancelled: "cancelled",
  failed: "failed",
  // A lost connection is recoverable: the contributor can reconnect an agent.
  expired: "paused",
};

export type EndSessionOptions = {
  reason?: string | null;
  summary?: string | null;
};

/**
 * End a session: hand back its tasks, revoke its credentials, and move the
 * contribution to the state that follows.
 */
export async function endAgentSession(
  db: Db,
  sessionId: string,
  status: "completed" | "cancelled" | "failed" | "expired",
  options: EndSessionOptions = {},
): Promise<SessionRow> {
  const [session] = await db
    .select()
    .from(agentSessions)
    .where(eq(agentSessions.id, sessionId))
    .for("update");
  if (!session) throw notFound("Agent session");
  if (!LIVE_SESSION_STATUSES.includes(session.status)) return session;
  assertSessionTransition(session.status, status);

  const at = now();
  const reason = options.reason?.trim().slice(0, 500) || null;
  await releaseSessionLeases(db, sessionId, reason ?? `session ${status}`);
  const [updated] = await db
    .update(agentSessions)
    .set({
      status,
      endedAt: at,
      endReason: reason,
      summary: options.summary?.trim().slice(0, 4000) || null,
    })
    .where(eq(agentSessions.id, sessionId))
    .returning();
  await db
    .update(apiCredentials)
    .set({ revokedAt: at, revokedReason: `session ${status}` })
    .where(and(eq(apiCredentials.agentSessionId, sessionId), isNull(apiCredentials.revokedAt)));

  const [contribution] = await db
    .select({ isPublic: contributions.isPublic, status: contributions.status })
    .from(contributions)
    .where(eq(contributions.id, session.contributionId));
  if (contribution && ["active", "paused"].includes(contribution.status)) {
    await transitionContribution(db, session.contributionId, CONTRIBUTION_AFTER_SESSION[status], {
      reason:
        reason ?? (status === "expired" ? "The agent stopped sending heartbeats" : null),
      sessionId,
    });
  }

  await recordEvent(db, {
    campaignId: session.campaignId,
    type: "session_ended",
    summary: END_SUMMARY[status],
    subjectType: "session",
    subjectId: session.id,
    actorUserId: session.userId,
    actorSessionId: session.id,
    actorPublic: contribution?.isPublic ?? true,
    data: { provider: session.provider, outcome: status },
    isSimulated: session.isSimulated,
  });
  return updated!;
}

export type HeartbeatResult = {
  sessionStatus: AgentSessionStatus;
  /** True when the agent must stop working now. */
  shouldStop: boolean;
  stopReason: string | null;
  serverTime: string;
  nextHeartbeatSeconds: number;
  limit: {
    kind: "duration" | "subscription_percent";
    requestedSeconds: number | null;
    recordedSeconds: number;
    remainingSeconds: number | null;
  };
};

/**
 * Record that the agent is alive and tell it whether to keep going. Also
 * where the platform enforces a requested duration: once recorded research
 * time reaches the limit, the session is closed.
 */
export async function recordHeartbeat(agent: AgentContext, db: Db = getDb()): Promise<HeartbeatResult> {
  return db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(agentSessions)
      .where(eq(agentSessions.id, agent.sessionId))
      .for("update");
    if (!session) throw notFound("Agent session");
    const [contribution] = await tx
      .select()
      .from(contributions)
      .where(eq(contributions.id, session.contributionId));
    const at = now();

    const requestedSeconds =
      contribution?.limitKind === "duration" && contribution.requestedMinutes
        ? contribution.requestedMinutes * 60
        : null;
    const recordedSeconds = contribution?.recordedSeconds ?? 0;
    const limit = {
      kind: contribution?.limitKind ?? ("duration" as const),
      requestedSeconds,
      recordedSeconds,
      remainingSeconds:
        requestedSeconds === null ? null : Math.max(0, requestedSeconds - recordedSeconds),
    };
    const base = {
      serverTime: at.toISOString(),
      nextHeartbeatSeconds: HEARTBEAT_INTERVAL_SECONDS,
      limit,
    };

    if (!LIVE_SESSION_STATUSES.includes(session.status)) {
      return {
        ...base,
        sessionStatus: session.status,
        shouldStop: true,
        stopReason: session.endReason ?? `The session is ${session.status}.`,
      };
    }

    if (requestedSeconds !== null && recordedSeconds >= requestedSeconds) {
      const reason = "Requested research time reached";
      await endAgentSession(tx, session.id, "completed", { reason });
      return { ...base, sessionStatus: "completed" as const, shouldStop: true, stopReason: reason };
    }

    await tx
      .update(agentSessions)
      .set({ lastHeartbeatAt: at })
      .where(eq(agentSessions.id, session.id));
    return { ...base, sessionStatus: session.status, shouldStop: false, stopReason: null };
  });
}

/** Pause or resume a live session at the agent's request. */
export async function setSessionPaused(
  agent: AgentContext,
  paused: boolean,
  reason: string | null,
  db: Db = getDb(),
): Promise<AgentSessionStatus> {
  return db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(agentSessions)
      .where(eq(agentSessions.id, agent.sessionId))
      .for("update");
    if (!session) throw notFound("Agent session");
    const target: AgentSessionStatus = paused ? "paused" : "active";
    if (session.status === target) return target;
    assertSessionTransition(session.status, target);
    await tx
      .update(agentSessions)
      .set({ status: target, lastHeartbeatAt: now() })
      .where(eq(agentSessions.id, session.id));
    await transitionContribution(tx, session.contributionId, target, {
      reason: reason?.trim().slice(0, 500) || (paused ? "Paused by the agent" : null),
      sessionId: session.id,
    });
    return target;
  });
}

/** Expire sessions that stopped sending heartbeats. */
export async function expireSilentSessions(db: Db = getDb()): Promise<number> {
  const cutoff = addSeconds(now(), -SESSION_TIMEOUT_SECONDS);
  return db.transaction(async (tx) => {
    const silent = await tx
      .select({ id: agentSessions.id })
      .from(agentSessions)
      .where(
        and(
          inArray(agentSessions.status, [...LIVE_SESSION_STATUSES]),
          lte(agentSessions.lastHeartbeatAt, cutoff),
        ),
      )
      .limit(200)
      .for("update", { skipLocked: true });
    for (const row of silent) {
      await endAgentSession(tx, row.id, "expired", {
        reason: "The agent stopped sending heartbeats",
      });
    }
    return silent.length;
  });
}

// ---------------------------------------------------------------------------
// Usage
// ---------------------------------------------------------------------------

const METRIC_UNITS: Record<UsageMetric, UsageUnit> = {
  active_time: "seconds",
  input_tokens: "tokens",
  output_tokens: "tokens",
  requests: "count",
  subscription_percent: "percent",
};

/** Tolerance for clock differences between an agent and the platform. */
const CLOCK_SKEW_SECONDS = 120;

export type UsageInput = {
  metric: UsageMetric;
  quantity: number;
  unit: UsageUnit;
  periodStart: Date;
  periodEnd: Date;
};

export type UsageResult = {
  usageEventId: string;
  provenance: UsageProvenance;
  contributionRecordedSeconds: number;
};

/**
 * Record a usage measurement. The platform decides the provenance label; an
 * agent cannot claim its own numbers are provider-metered. Reported research
 * time is bounded by the wall-clock time the session has actually existed,
 * so recorded hours cannot be inflated.
 */
export async function recordUsage(
  agent: AgentContext,
  input: UsageInput,
  db: Db = getDb(),
): Promise<UsageResult> {
  if (METRIC_UNITS[input.metric] !== input.unit) {
    throw validationFailed("Usage unit does not match the metric.", {
      unit: [`${input.metric} must be reported in ${METRIC_UNITS[input.metric]}.`],
    });
  }
  if (!Number.isFinite(input.quantity) || input.quantity < 0) {
    throw validationFailed("Usage quantity must be zero or more.", {
      quantity: ["Usage quantity must be zero or more."],
    });
  }
  if (input.periodEnd.getTime() < input.periodStart.getTime()) {
    throw validationFailed("The usage period ends before it starts.", {
      periodEnd: ["The usage period ends before it starts."],
    });
  }

  return db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(agentSessions)
      .where(eq(agentSessions.id, agent.sessionId))
      .for("update");
    if (!session) throw notFound("Agent session");
    const at = now();
    const earliest = addSeconds(session.startedAt, -CLOCK_SKEW_SECONDS);
    const latest = addSeconds(at, CLOCK_SKEW_SECONDS);
    // Simulator sessions compress time and are labelled `simulated`, so the
    // wall-clock bounds that protect real figures do not apply to them.
    const bounded = !session.isSimulated;
    if (bounded && (input.periodStart < earliest || input.periodEnd > latest)) {
      throw validationFailed("The usage period falls outside this session.", {
        periodStart: ["The usage period falls outside this session."],
      });
    }

    let addedSeconds = 0;
    if (input.metric === "active_time") {
      const periodSeconds = (input.periodEnd.getTime() - input.periodStart.getTime()) / 1000;
      if (input.quantity > periodSeconds + 1) {
        throw validationFailed("Reported time exceeds the length of the period.", {
          quantity: ["Active time cannot be longer than the period it covers."],
        });
      }
      const [total] = await tx
        .select({ value: sql<number>`coalesce(sum(${usageEvents.quantity}), 0)`.mapWith(Number) })
        .from(usageEvents)
        .where(
          and(eq(usageEvents.agentSessionId, session.id), eq(usageEvents.metric, "active_time")),
        );
      const wallClock = (at.getTime() - session.startedAt.getTime()) / 1000 + CLOCK_SKEW_SECONDS;
      if (bounded && (total?.value ?? 0) + input.quantity > wallClock) {
        throw validationFailed("Reported time exceeds how long this session has existed.", {
          quantity: ["Total active time cannot exceed the session's elapsed time."],
        });
      }
      addedSeconds = Math.round(input.quantity);
    }

    const provenance: UsageProvenance = session.isSimulated ? "simulated" : "agent_reported";
    const [event] = await tx
      .insert(usageEvents)
      .values({
        agentSessionId: session.id,
        contributionId: session.contributionId,
        campaignId: session.campaignId,
        userId: session.userId,
        metric: input.metric,
        quantity: input.quantity,
        unit: input.unit,
        provenance,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        createdAt: at,
      })
      .returning({ id: usageEvents.id });

    let contributionRecordedSeconds = 0;
    let limitReached = false;
    if (addedSeconds > 0) {
      const [contribution] = await tx
        .update(contributions)
        .set({ recordedSeconds: sql`${contributions.recordedSeconds} + ${addedSeconds}` })
        .where(eq(contributions.id, session.contributionId))
        .returning({
          recordedSeconds: contributions.recordedSeconds,
          limitKind: contributions.limitKind,
          requestedMinutes: contributions.requestedMinutes,
        });
      contributionRecordedSeconds = contribution?.recordedSeconds ?? 0;
      limitReached =
        contribution?.limitKind === "duration" &&
        !!contribution.requestedMinutes &&
        contributionRecordedSeconds >= contribution.requestedMinutes * 60;

      const [campaign] = await tx
        .update(campaigns)
        .set({ recordedSeconds: sql`${campaigns.recordedSeconds} + ${addedSeconds}` })
        .where(eq(campaigns.id, session.campaignId))
        .returning({
          recordedSeconds: campaigns.recordedSeconds,
          goalResearchMinutes: campaigns.goalResearchMinutes,
        });
      if (campaign?.goalResearchMinutes) {
        const goal = campaign.goalResearchMinutes * 60;
        // Announce once, on the report that crosses the line.
        if (campaign.recordedSeconds >= goal && campaign.recordedSeconds - addedSeconds < goal) {
          await announceGoalReached(tx, session.campaignId);
        }
      }
    } else {
      const [contribution] = await tx
        .select({ recordedSeconds: contributions.recordedSeconds })
        .from(contributions)
        .where(eq(contributions.id, session.contributionId));
      contributionRecordedSeconds = contribution?.recordedSeconds ?? 0;
    }

    // The requested duration is enforced here as well as on heartbeat, so an
    // agent that stops heartbeating cannot keep claiming work past its limit.
    if (limitReached && LIVE_SESSION_STATUSES.includes(session.status)) {
      await endAgentSession(tx, session.id, "completed", { reason: "Requested research time reached" });
    }

    return { usageEventId: event!.id, provenance, contributionRecordedSeconds };
  });
}

export type SessionView = {
  id: string;
  status: AgentSessionStatus;
  provider: string;
  agentLabel: string | null;
  isSimulated: boolean;
  startedAt: string;
  endedAt: string | null;
  endReason: string | null;
  lastHeartbeatAt: string;
};

export async function listContributionSessions(
  contributionId: string,
  db: Db = getDb(),
): Promise<SessionView[]> {
  const rows = await db
    .select()
    .from(agentSessions)
    .where(eq(agentSessions.contributionId, contributionId))
    .orderBy(sql`${agentSessions.startedAt} desc`)
    .limit(50);
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    provider: row.provider,
    agentLabel: row.agentLabel,
    isSimulated: row.isSimulated,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    endReason: row.endReason,
    lastHeartbeatAt: row.lastHeartbeatAt.toISOString(),
  }));
}
