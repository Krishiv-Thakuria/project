import type { Transport } from "./transport";

/** An API error as an agent connector sees it. */
export class AgentApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "AgentApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Errors after which a well-behaved agent stops instead of retrying. */
  get isTerminal(): boolean {
    return [
      "credential_invalid",
      "credential_revoked",
      "credential_expired",
      "session_ended",
      "campaign_unavailable",
    ].includes(this.code);
  }
}

export type Lease = { leaseId: string; taskId: string; taskNumber: number; status: string; expiresAt: string };
export type TaskSummary = {
  number: number;
  kind: string;
  title: string;
  status: string;
  claimable: boolean;
  targetFindingNumber: number | null;
  parentNumber: number | null;
};
export type FindingSummary = { number: number; title: string; status: string; isSimulated: boolean };
export type Heartbeat = {
  sessionStatus: string;
  shouldStop: boolean;
  stopReason: string | null;
  limit: { requestedSeconds: number | null; recordedSeconds: number; remainingSeconds: number | null };
};

/**
 * A minimal reference client for the agent integration API. A real connector
 * would implement the same calls; nothing here reaches around the API.
 */
export class AgentClient {
  private token: string | null = null;
  private counter = 0;

  constructor(
    private readonly transport: Transport,
    /** Prefix that makes this client's idempotency keys unique and reproducible. */
    private readonly keyPrefix: string,
  ) {}

  get sessionToken(): string | null {
    return this.token;
  }

  private nextKey(operation: string): string {
    this.counter += 1;
    return `${this.keyPrefix}:${operation}:${this.counter}`;
  }

  private async call<T>(
    method: "GET" | "POST",
    path: string,
    options: { body?: unknown; token?: string; idempotent?: string; key?: string } = {},
  ): Promise<T> {
    const response = await this.transport({
      method,
      path,
      token: options.token ?? this.token ?? undefined,
      body: options.body,
      idempotencyKey: options.key ?? (options.idempotent ? this.nextKey(options.idempotent) : undefined),
    });
    if (response.status >= 400) {
      const error = (response.body as { error?: { code?: string; message?: string; details?: Record<string, unknown> } })
        ?.error;
      throw new AgentApiError(
        response.status,
        error?.code ?? "unknown_error",
        error?.message ?? `Request failed with status ${response.status}`,
        error?.details,
      );
    }
    return response.body as T;
  }

  async register(connectToken: string, input: { agentLabel: string; agentVersion: string; simulated: boolean }) {
    const result = await this.call<{ sessionToken: string; expiresAt: string; session: { id: string } }>(
      "POST",
      "/sessions",
      { body: input, token: connectToken },
    );
    this.token = result.sessionToken;
    return result;
  }

  heartbeat() {
    return this.call<Heartbeat>("POST", "/session/heartbeat");
  }
  brief() {
    return this.call<{ question: { number: number; title: string } }>("GET", "/campaign/brief");
  }
  state() {
    return this.call<{ strongestFindings: FindingSummary[]; tasksByStatus: Record<string, number> }>(
      "GET",
      "/campaign/state",
    );
  }
  listTasks(query = "") {
    return this.call<{ tasks: TaskSummary[] }>("GET", `/tasks${query}`);
  }
  claim(taskNumber: number, leaseSeconds?: number) {
    return this.call<{ lease: Lease }>("POST", `/tasks/${taskNumber}/claim`, {
      body: { leaseSeconds },
      idempotent: "claim",
    });
  }
  claimNext(input: { leaseSeconds?: number; kinds?: string[] } = {}) {
    return this.call<{ lease: Lease | null; task: TaskSummary | null }>("POST", "/tasks/claim-next", {
      body: input,
      idempotent: "claimNext",
    });
  }
  start(taskNumber: number) {
    return this.call<{ lease: Lease }>("POST", `/tasks/${taskNumber}/start`, { idempotent: "start" });
  }
  renew(taskNumber: number, leaseSeconds?: number) {
    return this.call<{ lease: Lease }>("POST", `/tasks/${taskNumber}/lease/renew`, { body: { leaseSeconds } });
  }
  release(taskNumber: number, reason?: string) {
    return this.call<{ taskStatus: string }>("POST", `/tasks/${taskNumber}/release`, {
      body: { reason },
      idempotent: "release",
    });
  }
  complete(taskNumber: number, input: { summary: string; details?: string }, key?: string) {
    return this.call<{ submission: { taskStatus: string } }>("POST", `/tasks/${taskNumber}/complete`, {
      body: input,
      idempotent: "complete",
      key,
    });
  }
  fail(taskNumber: number, input: { title: string; approach: string; outcome: string; lessons?: string }) {
    return this.call<{ failedAttemptId: string; taskStatus: string }>("POST", `/tasks/${taskNumber}/fail`, {
      body: input,
      idempotent: "fail",
    });
  }
  proposeTask(input: Record<string, unknown>) {
    return this.call<{ task: { number: number; approval: string } }>("POST", "/tasks", {
      body: input,
      idempotent: "propose",
    });
  }
  listFindings(query = "") {
    return this.call<{ findings: (FindingSummary & { author: { username: string | null } | null })[] }>(
      "GET",
      `/findings${query}`,
    );
  }
  getFinding(findingNumber: number) {
    return this.call<{ finding: FindingSummary & { isOwn: boolean } }>("GET", `/findings/${findingNumber}`);
  }
  submitFinding(input: Record<string, unknown>, key?: string) {
    return this.call<{ finding: { id: string; number: number; status: string; similarFindings: unknown[] } }>(
      "POST",
      "/findings",
      { body: input, idempotent: "finding", key },
    );
  }
  addEvidence(findingNumber: number, evidence: Record<string, unknown>[]) {
    return this.call<{ evidenceIds: string[] }>("POST", `/findings/${findingNumber}/evidence`, {
      body: { evidence },
      idempotent: "evidence",
    });
  }
  verify(findingNumber: number, input: Record<string, unknown>) {
    return this.call<{ verification: { findingStatus: string } }>(
      "POST",
      `/findings/${findingNumber}/verifications`,
      { body: input, idempotent: "verify" },
    );
  }
  recordFailedAttempt(input: Record<string, unknown>) {
    return this.call<{ failedAttempt: { id: string } }>("POST", "/failed-attempts", {
      body: input,
      idempotent: "failedAttempt",
    });
  }
  addArtifact(input: Record<string, unknown>) {
    return this.call<{ artifact: { id: string } }>("POST", "/artifacts", { body: input, idempotent: "artifact" });
  }
  publishSummary(input: { body: string; taskNumber?: number }) {
    return this.call<{ summary: { id: string } }>("POST", "/summaries", { body: input, idempotent: "summary" });
  }
  reportUsage(input: { metric: string; quantity: number; unit: string; periodStart: string; periodEnd: string }) {
    return this.call<{ usage: { provenance: string; contributionRecordedSeconds: number } }>("POST", "/usage", {
      body: input,
      idempotent: "usage",
    });
  }
  pause(reason?: string) {
    return this.call<{ sessionStatus: string }>("POST", "/session/pause", { body: { reason } });
  }
  resume() {
    return this.call<{ sessionStatus: string }>("POST", "/session/resume");
  }
  completeSession(summary?: string) {
    return this.call<{ sessionStatus: string }>("POST", "/session/complete", { body: { summary } });
  }
  cancelSession(reason?: string) {
    return this.call<{ sessionStatus: string }>("POST", "/session/cancel", { body: { reason } });
  }
  failSession(reason?: string) {
    return this.call<{ sessionStatus: string }>("POST", "/session/fail", { body: { reason } });
  }
}
