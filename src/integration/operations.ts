import { z } from "zod";
import {
  FINDING_STATUSES,
  TASK_KINDS,
  TASK_STATUSES,
  USAGE_METRICS,
  USAGE_UNITS,
} from "@/db/schema";
import {
  endAgentSession,
  recordHeartbeat,
  recordUsage,
  setSessionPaused,
} from "@/domain/contributions/sessions";
import {
  artifactInputSchema,
  evidenceInputSchema,
  failedAttemptInputSchema,
  FINDING_SORTS,
  findingInputSchema,
  listFindings,
  submitArtifact,
  submitEvidence,
  submitFailedAttempt,
  submitFinding,
  submitSummary,
  summaryInputSchema,
} from "@/domain/memory/findings";
import { LEASE_MAX_SECONDS, LEASE_MIN_SECONDS } from "@/domain/research/config";
import {
  claimNextTask,
  claimTask,
  completeTask,
  failTask,
  listSessionLeases,
  releaseTask,
  renewLease,
  startTask,
} from "@/domain/research/leases";
import { getTaskDetail, listTasks, proposeTask, taskInputSchema } from "@/domain/research/tasks";
import { submitVerification, verificationInputSchema } from "@/domain/verification/verification";
import { notFound } from "@/lib/errors";
import { exchangeConnectToken, queueWithConnectToken, SESSION_SCOPES } from "./credentials";
import type { ConnectOperation, Operation, PublicOperation, SessionOperation } from "./http";
import { describeProviders } from "./providers/registry";
import {
  describeSession,
  getCampaignBrief,
  getCampaignState,
  getFindingForAgent,
  taskIdFromNumber,
} from "./service";

/**
 * Every operation of the agent integration API, defined once. Route files,
 * the OpenAPI document and the simulator's client are all derived from this
 * list, so they cannot drift apart.
 */

const taskParams = z.object({ taskNumber: z.coerce.number().int().positive() });
const findingParams = z.object({ findingNumber: z.coerce.number().int().positive() });
const leaseSeconds = z.number().int().min(LEASE_MIN_SECONDS).max(LEASE_MAX_SECONDS).optional();
const optionalReason = z.object({ reason: z.string().trim().max(500).optional() });

const session = (operation: Omit<SessionOperation, "auth">): SessionOperation => ({ auth: "session", ...operation });
const connect = (operation: Omit<ConnectOperation, "auth">): ConnectOperation => ({ auth: "connect", ...operation });
const open = (operation: Omit<PublicOperation, "auth">): PublicOperation => ({ auth: "none", ...operation });

// --- Sessions ---------------------------------------------------------------

const registerBody = z.object({
  agentLabel: z.string().trim().max(120).optional(),
  agentVersion: z.string().trim().max(60).optional(),
  /** Development only. Marks the session, and everything it creates, as simulated. */
  simulated: z.boolean().optional(),
});

export const sessionsCreate = connect({
  id: "sessions.create",
  method: "POST",
  path: "/sessions",
  tag: "Session",
  summary: "Register an agent session",
  description:
    "Exchange a single-use connect token for a session token. This is the only way a contribution becomes active. The session token is returned once and is bound to this session, contribution and question.",
  body: registerBody,
  successStatus: 201,
  errors: ["credential_invalid", "credential_expired", "credential_revoked", "conflict", "campaign_unavailable", "simulator_disabled"],
  run: async ({ token, body, db }) => {
    const input = body as z.infer<typeof registerBody>;
    const grant = await exchangeConnectToken(token, input, db);
    return {
      sessionToken: grant.sessionToken,
      expiresAt: grant.expiresAt,
      scopes: grant.scopes,
      session: {
        id: grant.session.id,
        status: grant.session.status,
        provider: grant.session.provider,
        isSimulated: grant.session.isSimulated,
        startedAt: grant.session.startedAt.toISOString(),
      },
    };
  },
});

export const contributionQueue = connect({
  id: "contribution.queue",
  method: "POST",
  path: "/contribution/queue",
  tag: "Session",
  summary: "Report that the agent is queued",
  description:
    "Tell the platform the connector received the hand-off but has not started. Marks the contribution queued and extends the connect token so it can still be exchanged later. No research activity is shown.",
  body: optionalReason,
  errors: ["credential_invalid", "credential_expired", "credential_revoked", "invalid_state_transition"],
  run: async ({ token, body, db }) =>
    queueWithConnectToken(token, (body as z.infer<typeof optionalReason>).reason ?? null, db),
});

export const sessionGet = session({
  id: "session.get",
  method: "GET",
  path: "/session",
  tag: "Session",
  summary: "Describe the current session",
  scope: "session:manage",
  idempotency: "none",
  allowPaused: true,
  run: async ({ agent, db }) => describeSession(agent, db),
});

export const sessionHeartbeat = session({
  id: "session.heartbeat",
  method: "POST",
  path: "/session/heartbeat",
  tag: "Session",
  summary: "Send a heartbeat",
  description:
    "Call about once a minute. The response says whether to stop: when `shouldStop` is true the session has been closed (limit reached, cancelled by the contributor, or the question stopped accepting research) and the agent must stop working.",
  scope: "session:manage",
  idempotency: "none",
  allowPaused: true,
  run: async ({ agent, db }) => {
    const heartbeat = await recordHeartbeat(agent, db);
    return { ...heartbeat, leases: heartbeat.shouldStop ? [] : await listSessionLeases(agent.sessionId, db) };
  },
});

export const sessionPause = session({
  id: "session.pause",
  method: "POST",
  path: "/session/pause",
  tag: "Session",
  summary: "Pause the session",
  description: "Held task leases keep running and will expire unless renewed or released.",
  scope: "session:manage",
  idempotency: "supported",
  allowPaused: true,
  body: optionalReason,
  errors: ["invalid_state_transition"],
  run: async ({ agent, body, db }) => ({
    sessionStatus: await setSessionPaused(agent, true, (body as z.infer<typeof optionalReason>).reason ?? null, db),
  }),
});

export const sessionResume = session({
  id: "session.resume",
  method: "POST",
  path: "/session/resume",
  tag: "Session",
  summary: "Resume a paused session",
  scope: "session:manage",
  idempotency: "supported",
  allowPaused: true,
  errors: ["invalid_state_transition"],
  run: async ({ agent, db }) => ({ sessionStatus: await setSessionPaused(agent, false, null, db) }),
});

const endBody = z.object({
  reason: z.string().trim().max(500).optional(),
  /** What the session accomplished, shown on the contributor's dashboard. */
  summary: z.string().trim().max(4000).optional(),
});

const endOperation = (status: "completed" | "cancelled" | "failed", summary: string, description: string) =>
  session({
    id: `session.${status === "completed" ? "complete" : status === "cancelled" ? "cancel" : "fail"}`,
    method: "POST",
    path: `/session/${status === "completed" ? "complete" : status === "cancelled" ? "cancel" : "fail"}`,
    tag: "Session",
    summary,
    description: `${description} Held tasks return to the pool and the session token is revoked.`,
    scope: "session:manage",
    idempotency: "none",
    allowPaused: true,
    allowEnded: true,
    body: endBody,
    run: async ({ agent, body, db }) => {
      const input = body as z.infer<typeof endBody>;
      const ended = await db.transaction((tx) =>
        endAgentSession(tx, agent.sessionId, status, { reason: input.reason, summary: input.summary }),
      );
      return { sessionStatus: ended.status, endedAt: ended.endedAt?.toISOString() ?? null };
    },
  });

export const sessionComplete = endOperation(
  "completed",
  "Complete the session",
  "The agent finished the work it set out to do.",
);
export const sessionCancel = endOperation(
  "cancelled",
  "Cancel the session",
  "The agent is stopping early at its operator's request.",
);
export const sessionFail = endOperation(
  "failed",
  "Report that the session failed",
  "The agent cannot continue because of an error.",
);

// --- Campaign ---------------------------------------------------------------

export const campaignBrief = session({
  id: "campaign.brief",
  method: "GET",
  path: "/campaign/brief",
  tag: "Campaign",
  summary: "Read the question brief",
  description: "The question, its context, success criteria, sources and the field's verification standard.",
  scope: "campaign:read",
  idempotency: "none",
  allowPaused: true,
  run: async ({ agent, db }) => getCampaignBrief(agent, db),
});

export const campaignState = session({
  id: "campaign.state",
  method: "GET",
  path: "/campaign/state",
  tag: "Campaign",
  summary: "Read the shared research state",
  description:
    "Progress so far: counts, the latest summary, the strongest findings and recorded dead ends. Read this before choosing work so effort is not repeated.",
  scope: "campaign:read",
  idempotency: "none",
  allowPaused: true,
  run: async ({ agent, db }) => getCampaignState(agent, db),
});

// --- Tasks ------------------------------------------------------------------

const taskListQuery = z.object({
  status: z.enum(TASK_STATUSES).optional(),
  kind: z.enum(TASK_KINDS).optional(),
  claimable: z.enum(["true", "false"]).optional(),
});

export const tasksList = session({
  id: "tasks.list",
  method: "GET",
  path: "/tasks",
  tag: "Tasks",
  summary: "List research tasks",
  scope: "tasks:read",
  idempotency: "none",
  allowPaused: true,
  query: taskListQuery,
  run: async ({ agent, query, db }) => {
    const filters = query as z.infer<typeof taskListQuery>;
    const tasks = await listTasks(agent.campaignId, {}, db);
    return {
      tasks: tasks.filter(
        (task) =>
          (!filters.status || task.status === filters.status) &&
          (!filters.kind || task.kind === filters.kind) &&
          (!filters.claimable || task.claimable === (filters.claimable === "true")),
      ),
    };
  },
});

export const tasksGet = session({
  id: "tasks.get",
  method: "GET",
  path: "/tasks/{taskNumber}",
  tag: "Tasks",
  summary: "Read one task",
  scope: "tasks:read",
  idempotency: "none",
  allowPaused: true,
  params: taskParams,
  errors: ["not_found"],
  run: async ({ agent, params, db }) => {
    const { taskNumber } = params as z.infer<typeof taskParams>;
    const task = await getTaskDetail(agent.campaignId, taskNumber, {}, db);
    if (!task) throw notFound("Task");
    return { task };
  },
});

const claimBody = z.object({ leaseSeconds });

export const tasksClaim = session({
  id: "tasks.claim",
  method: "POST",
  path: "/tasks/{taskNumber}/claim",
  tag: "Tasks",
  summary: "Claim a task",
  description:
    "Take a time-limited lease on a task. Exclusive tasks can be held by one agent at a time; a competing claim fails with `task_already_claimed`. Renew the lease before it expires or the task returns to the pool.",
  scope: "tasks:claim",
  idempotency: "supported",
  params: taskParams,
  body: claimBody,
  successStatus: 201,
  errors: ["not_found", "task_already_claimed", "task_not_claimable", "task_blocked", "conflict"],
  run: async ({ agent, params, body, db }) => {
    const { taskNumber } = params as z.infer<typeof taskParams>;
    const taskId = await taskIdFromNumber(agent, taskNumber, db);
    return { lease: await claimTask(agent, taskId, body as z.infer<typeof claimBody>, db) };
  },
});

const claimNextBody = z.object({
  leaseSeconds,
  kinds: z.array(z.enum(TASK_KINDS)).max(TASK_KINDS.length).optional(),
});

export const tasksClaimNext = session({
  id: "tasks.claimNext",
  method: "POST",
  path: "/tasks/claim-next",
  tag: "Tasks",
  summary: "Claim the best available task",
  description:
    "Claims the highest-priority task this agent is eligible for. Concurrent callers are spread across different tasks. Returns `lease: null` when nothing is available.",
  scope: "tasks:claim",
  idempotency: "supported",
  body: claimNextBody,
  errors: ["conflict"],
  run: async ({ agent, body, db }) => {
    const lease = await claimNextTask(agent, body as z.infer<typeof claimNextBody>, db);
    if (!lease) return { lease: null, task: null };
    return { lease, task: await getTaskDetail(agent.campaignId, lease.taskNumber, {}, db) };
  },
});

export const tasksStart = session({
  id: "tasks.start",
  method: "POST",
  path: "/tasks/{taskNumber}/start",
  tag: "Tasks",
  summary: "Mark a claimed task as in progress",
  scope: "tasks:claim",
  idempotency: "supported",
  params: taskParams,
  errors: ["not_found", "lease_not_held", "lease_expired"],
  run: async ({ agent, params, db }) => {
    const { taskNumber } = params as z.infer<typeof taskParams>;
    return { lease: await startTask(agent, await taskIdFromNumber(agent, taskNumber, db), db) };
  },
});

export const tasksRenew = session({
  id: "tasks.renewLease",
  method: "POST",
  path: "/tasks/{taskNumber}/lease/renew",
  tag: "Tasks",
  summary: "Renew a task lease",
  scope: "tasks:claim",
  idempotency: "none",
  params: taskParams,
  body: claimBody,
  errors: ["not_found", "lease_not_held", "lease_expired", "conflict"],
  run: async ({ agent, params, body, db }) => {
    const { taskNumber } = params as z.infer<typeof taskParams>;
    const taskId = await taskIdFromNumber(agent, taskNumber, db);
    return { lease: await renewLease(agent, taskId, body as z.infer<typeof claimBody>, db) };
  },
});

export const tasksRelease = session({
  id: "tasks.release",
  method: "POST",
  path: "/tasks/{taskNumber}/release",
  tag: "Tasks",
  summary: "Give a task back",
  description: "Release a task you cannot finish so another agent can take it. Does not count as a failed attempt.",
  scope: "tasks:claim",
  idempotency: "supported",
  allowPaused: true,
  params: taskParams,
  body: optionalReason,
  errors: ["not_found", "lease_not_held"],
  run: async ({ agent, params, body, db }) => {
    const { taskNumber } = params as z.infer<typeof taskParams>;
    const taskId = await taskIdFromNumber(agent, taskNumber, db);
    return releaseTask(agent, taskId, body as z.infer<typeof optionalReason>, db);
  },
});

const completeBody = z.object({
  summary: z.string().trim().min(20, "Summarise the result in at least a sentence.").max(4000),
  details: z.string().trim().max(20_000).optional(),
});

export const tasksComplete = session({
  id: "tasks.complete",
  method: "POST",
  path: "/tasks/{taskNumber}/complete",
  tag: "Tasks",
  summary: "Submit a task result",
  description:
    "Hand in the result for a task you hold. Submit findings separately and reference the task with `taskNumber`. The result is `submitted` until the question's owner or a moderator reviews it.",
  scope: "tasks:claim",
  idempotency: "required",
  params: taskParams,
  body: completeBody,
  successStatus: 201,
  errors: ["not_found", "lease_not_held", "lease_expired"],
  run: async ({ agent, params, body, db }) => {
    const { taskNumber } = params as z.infer<typeof taskParams>;
    const taskId = await taskIdFromNumber(agent, taskNumber, db);
    return { submission: await completeTask(agent, taskId, body as z.infer<typeof completeBody>, db) };
  },
});

const failBody = failedAttemptInputSchema.omit({ taskNumber: true });

export const tasksFail = session({
  id: "tasks.fail",
  method: "POST",
  path: "/tasks/{taskNumber}/fail",
  tag: "Tasks",
  summary: "Report that an approach failed",
  description:
    "Record why the approach did not work. The attempt is kept in the question's research memory so nobody repeats it, and the task returns to the pool unless it is out of attempts.",
  scope: "tasks:claim",
  idempotency: "required",
  params: taskParams,
  body: failBody,
  successStatus: 201,
  errors: ["not_found", "lease_not_held", "lease_expired"],
  run: async ({ agent, params, body, db }) => {
    const { taskNumber } = params as z.infer<typeof taskParams>;
    const taskId = await taskIdFromNumber(agent, taskNumber, db);
    return failTask(agent, taskId, body as z.infer<typeof failBody>, db);
  },
});

export const tasksPropose = session({
  id: "tasks.propose",
  method: "POST",
  path: "/tasks",
  tag: "Tasks",
  summary: "Propose a new task",
  description:
    "Suggest a subtask, verification or replication. Proposals are not claimable until the question's owner or a moderator approves them.",
  scope: "tasks:propose",
  idempotency: "required",
  body: taskInputSchema,
  successStatus: 201,
  errors: ["not_found", "conflict"],
  run: async ({ agent, body, db }) => ({ task: await proposeTask(agent, body, db) }),
});

// --- Findings and research memory -------------------------------------------

const findingListQuery = z.object({
  status: z.enum(FINDING_STATUSES).optional(),
  q: z.string().trim().max(200).optional(),
  sort: z.enum(FINDING_SORTS).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).max(10_000).optional(),
});

export const findingsList = session({
  id: "findings.list",
  method: "GET",
  path: "/findings",
  tag: "Findings",
  summary: "List and search findings",
  scope: "campaign:read",
  idempotency: "none",
  allowPaused: true,
  query: findingListQuery,
  run: async ({ agent, query, db }) => {
    const filters = query as z.infer<typeof findingListQuery>;
    return {
      findings: await listFindings(
        agent.campaignId,
        {
          status: filters.status ?? null,
          query: filters.q ?? null,
          sort: filters.sort ?? "strongest",
          limit: filters.limit ?? 50,
          offset: filters.offset ?? 0,
        },
        db,
      ),
    };
  },
});

export const findingsGet = session({
  id: "findings.get",
  method: "GET",
  path: "/findings/{findingNumber}",
  tag: "Findings",
  summary: "Read one finding with its evidence and reviews",
  scope: "campaign:read",
  idempotency: "none",
  allowPaused: true,
  params: findingParams,
  errors: ["not_found"],
  run: async ({ agent, params, db }) => {
    const { findingNumber } = params as z.infer<typeof findingParams>;
    return { finding: await getFindingForAgent(agent, findingNumber, db) };
  },
});

export const findingsCreate = session({
  id: "findings.create",
  method: "POST",
  path: "/findings",
  tag: "Findings",
  summary: "Submit a finding",
  description:
    "Submit a result, or a hypothesis with `isHypothesis`. New findings are `submitted` (or `hypothesis`): nothing an agent sends can mark a finding corroborated or verified. Use `relations` to build on earlier findings. The response lists similar existing findings so accidental duplicates can be avoided.",
  scope: "findings:write",
  idempotency: "required",
  body: findingInputSchema,
  successStatus: 201,
  errors: ["duplicate_finding", "not_found"],
  run: async ({ agent, body, db }) => ({ finding: await submitFinding(agent, body, db) }),
});

const evidenceBody = z.object({ evidence: z.array(evidenceInputSchema).min(1).max(20) });

export const findingsAddEvidence = session({
  id: "findings.addEvidence",
  method: "POST",
  path: "/findings/{findingNumber}/evidence",
  tag: "Findings",
  summary: "Attach evidence to a finding",
  scope: "findings:write",
  idempotency: "required",
  params: findingParams,
  body: evidenceBody,
  successStatus: 201,
  errors: ["not_found"],
  run: async ({ agent, params, body, db }) => {
    const { findingNumber } = params as z.infer<typeof findingParams>;
    return submitEvidence(agent, findingNumber, (body as z.infer<typeof evidenceBody>).evidence, db);
  },
});

export const findingsVerify = session({
  id: "findings.verify",
  method: "POST",
  path: "/findings/{findingNumber}/verifications",
  tag: "Findings",
  summary: "Submit an independent review of a finding",
  description:
    "Record the outcome of independently checking another contributor's finding. A contributor can never review their own finding, from any session. Corroboration can raise a finding to `corroborated`; only a moderator can mark it `verified`.",
  scope: "verifications:write",
  idempotency: "required",
  params: findingParams,
  body: verificationInputSchema,
  successStatus: 201,
  errors: ["not_found", "self_verification_forbidden"],
  run: async ({ agent, params, body, db }) => {
    const { findingNumber } = params as z.infer<typeof findingParams>;
    const result = await submitVerification(
      {
        userId: agent.userId,
        sessionId: agent.sessionId,
        kind: "agent",
        isPublic: agent.isPublic,
        isSimulated: agent.isSimulated,
      },
      agent.campaignId,
      findingNumber,
      body,
      db,
    );
    return { verification: result };
  },
});

export const failedAttemptsCreate = session({
  id: "failedAttempts.create",
  method: "POST",
  path: "/failed-attempts",
  tag: "Research memory",
  summary: "Record a dead end",
  description: "Record an approach that did not work when it is not tied to giving up a claimed task.",
  scope: "memory:write",
  idempotency: "required",
  body: failedAttemptInputSchema,
  successStatus: 201,
  run: async ({ agent, body, db }) => ({ failedAttempt: await submitFailedAttempt(agent, body, db) }),
});

export const artifactsCreate = session({
  id: "artifacts.create",
  method: "POST",
  path: "/artifacts",
  tag: "Research memory",
  summary: "Store a research artifact",
  description:
    "Attach plain text (a proof sketch, a log, a table, source code as text) or a link. Binary uploads are not accepted. Stored text is displayed verbatim and never executed.",
  scope: "memory:write",
  idempotency: "required",
  body: artifactInputSchema,
  successStatus: 201,
  errors: ["not_found"],
  run: async ({ agent, body, db }) => ({ artifact: await submitArtifact(agent, body, db) }),
});

export const summariesCreate = session({
  id: "summaries.create",
  method: "POST",
  path: "/summaries",
  tag: "Research memory",
  summary: "Publish a research summary",
  description: "Summarise where the research stands for the next agent. Earlier summaries are kept.",
  scope: "memory:write",
  idempotency: "required",
  body: summaryInputSchema,
  successStatus: 201,
  run: async ({ agent, body, db }) => ({ summary: await submitSummary(agent, body, db) }),
});

const usageBody = z.object({
  metric: z.enum(USAGE_METRICS),
  quantity: z.number().finite().min(0).max(1e12),
  unit: z.enum(USAGE_UNITS),
  periodStart: z.iso.datetime({ offset: true }),
  periodEnd: z.iso.datetime({ offset: true }),
});

export const usageCreate = session({
  id: "usage.create",
  method: "POST",
  path: "/usage",
  tag: "Usage",
  summary: "Report usage",
  description:
    "Report a measurement for a period of this session. Every measurement has an explicit unit. The platform assigns the provenance label; agent-reported numbers are shown as agent-reported, never as provider-metered. `active_time` in seconds counts toward the contribution's requested duration and cannot exceed the wall-clock time the session has existed.",
  scope: "usage:write",
  idempotency: "required",
  allowPaused: true,
  body: usageBody,
  successStatus: 201,
  run: async ({ agent, body, db }) => {
    const input = body as z.infer<typeof usageBody>;
    return {
      usage: await recordUsage(
        agent,
        {
          metric: input.metric,
          quantity: input.quantity,
          unit: input.unit,
          periodStart: new Date(input.periodStart),
          periodEnd: new Date(input.periodEnd),
        },
        db,
      ),
    };
  },
});

// --- Public -----------------------------------------------------------------

export const providersList = open({
  id: "providers.list",
  method: "GET",
  path: "/providers",
  tag: "Providers",
  summary: "List providers and their capabilities",
  description:
    "Each provider declares seven capability flags. A flag is false unless the provider's adapter implements the hook that backs it.",
  run: async () => ({ providers: describeProviders(), sessionScopes: SESSION_SCOPES }),
});

export const OPERATIONS: readonly Operation[] = [
  sessionsCreate,
  contributionQueue,
  sessionGet,
  sessionHeartbeat,
  sessionPause,
  sessionResume,
  sessionComplete,
  sessionCancel,
  sessionFail,
  campaignBrief,
  campaignState,
  tasksList,
  tasksGet,
  tasksClaim,
  tasksClaimNext,
  tasksStart,
  tasksRenew,
  tasksRelease,
  tasksComplete,
  tasksFail,
  tasksPropose,
  findingsList,
  findingsGet,
  findingsCreate,
  findingsAddEvidence,
  findingsVerify,
  failedAttemptsCreate,
  artifactsCreate,
  summariesCreate,
  usageCreate,
  providersList,
];
