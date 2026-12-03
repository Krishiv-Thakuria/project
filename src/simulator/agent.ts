import { now } from "@/lib/clock";
import { AgentApiError, type AgentClient, type TaskSummary } from "./client";
import {
  artifactContent,
  evidenceContent,
  failedAttemptContent,
  findingContent,
  hypothesisContent,
  pickAngle,
  proposedTaskContent,
  summaryContent,
  taskResultContent,
  verificationContent,
} from "./content";
import type { Random } from "./random";

/**
 * How a simulated agent tends to behave. Profiles exist so a simulation shows
 * the whole system: ordinary research, independent verification, and the
 * failure paths (abandoned leases, failed approaches, early cancellation).
 */
export type AgentProfile = "researcher" | "verifier" | "unreliable";

export type StepOutcome =
  | { kind: "stopped"; reason: string }
  | { kind: "claimed"; taskNumber: number }
  | { kind: "finding"; findingNumber: number; taskNumber: number | null }
  | { kind: "hypothesis"; findingNumber: number }
  | { kind: "verified"; findingNumber: number; outcome: string; findingStatus: string }
  | { kind: "failed_attempt"; taskNumber: number }
  | { kind: "abandoned"; taskNumber: number }
  | { kind: "proposed"; taskNumber: number }
  | { kind: "summary" }
  | { kind: "idle" };

export type SimulatedAgentOptions = {
  client: AgentClient;
  random: Random;
  label: string;
  profile: AgentProfile;
  /** Methods the question's field accepts, so simulated reviews are plausible. */
  verificationMethods: readonly string[];
  questionTitle: string;
  /** Seconds a task lease should last. Short leases make expiry easy to watch. */
  leaseSeconds?: number;
};

/**
 * A scripted stand-in for a research agent. It only ever acts through
 * `AgentClient`, i.e. through the public integration API, exactly as a real
 * Codex or Claude Code connector will.
 */
export class SimulatedAgent {
  readonly label: string;
  readonly profile: AgentProfile;
  private readonly client: AgentClient;
  private readonly random: Random;
  private readonly options: SimulatedAgentOptions;
  private current: TaskSummary | null = null;
  private stopped: string | null = null;
  private reviewed = new Set<number>();
  readonly history: StepOutcome[] = [];

  constructor(options: SimulatedAgentOptions) {
    this.options = options;
    this.client = options.client;
    this.random = options.random;
    this.label = options.label;
    this.profile = options.profile;
  }

  get isStopped(): boolean {
    return this.stopped !== null;
  }

  get stopReason(): string | null {
    return this.stopped;
  }

  async connect(connectToken: string): Promise<void> {
    await this.client.register(connectToken, {
      agentLabel: this.label,
      agentVersion: "simulator-1",
      simulated: true,
    });
  }

  /** Do one unit of work. Never throws for expected API refusals. */
  async step(): Promise<StepOutcome> {
    if (this.stopped) return { kind: "stopped", reason: this.stopped };
    let outcome: StepOutcome;
    try {
      const heartbeat = await this.client.heartbeat();
      if (heartbeat.shouldStop) {
        this.stopped = heartbeat.stopReason ?? "The platform asked the agent to stop";
        outcome = { kind: "stopped", reason: this.stopped };
      } else {
        outcome = this.current ? await this.finishTask(this.current) : await this.findWork();
      }
    } catch (error) {
      if (error instanceof AgentApiError && error.isTerminal) {
        this.stopped = error.message;
        this.current = null;
        outcome = { kind: "stopped", reason: error.message };
      } else if (error instanceof AgentApiError && ["lease_expired", "lease_not_held"].includes(error.code)) {
        // The lease ran out while the agent was "working". Move on.
        this.current = null;
        outcome = { kind: "idle" };
      } else {
        throw error;
      }
    }
    this.history.push(outcome);
    return outcome;
  }

  async finish(mode: "complete" | "cancel" = "complete"): Promise<void> {
    if (this.stopped) return;
    try {
      if (this.current) {
        await this.client.release(this.current.number, "Session ending").catch(() => undefined);
        this.current = null;
      }
      if (mode === "complete") {
        await this.client.completeSession("Simulated session finished. Demonstration data only.");
      } else {
        await this.client.cancelSession("Simulated early stop");
      }
    } catch (error) {
      if (!(error instanceof AgentApiError)) throw error;
    }
    this.stopped = mode === "complete" ? "Session completed" : "Session cancelled";
  }

  private async findWork(): Promise<StepOutcome> {
    const wantsReview = this.profile === "verifier" ? this.random.chance(0.8) : this.random.chance(0.2);
    const leaseSeconds = this.options.leaseSeconds;
    let claimed = wantsReview
      ? await this.client.claimNext({ leaseSeconds, kinds: ["verification", "replication"] })
      : await this.client.claimNext({ leaseSeconds });
    if (!claimed.lease && wantsReview) claimed = await this.client.claimNext({ leaseSeconds });

    if (claimed.lease && claimed.task) {
      await this.client.start(claimed.task.number);
      this.current = claimed.task;
      return { kind: "claimed", taskNumber: claimed.task.number };
    }

    // Nothing to claim: review someone else's finding, or take stock.
    const review = await this.reviewAnyFinding();
    if (review) return review;
    if (this.random.chance(0.35)) {
      const angle = pickAngle(this.random);
      const result = await this.client.submitFinding(
        hypothesisContent(this.random, this.options.questionTitle, angle),
      );
      return { kind: "hypothesis", findingNumber: result.finding.number };
    }
    if (this.random.chance(0.5)) {
      const state = await this.client.state();
      const open = (state.tasksByStatus.available ?? 0) + (state.tasksByStatus.claimed ?? 0);
      await this.client.publishSummary(
        summaryContent({ findings: state.strongestFindings.length, tasksOpen: open }),
      );
      return { kind: "summary" };
    }
    return { kind: "idle" };
  }

  private pickOutcome(): "corroborates" | "refutes" | "inconclusive" {
    const roll = this.random.next();
    if (roll < 0.72) return "corroborates";
    if (roll < 0.88) return "inconclusive";
    return "refutes";
  }

  private async review(findingNumber: number): Promise<StepOutcome | null> {
    const outcome = this.pickOutcome();
    const method = this.random.pick(
      this.options.verificationMethods.length > 0 ? this.options.verificationMethods : ["reproduction"],
    );
    try {
      const result = await this.client.verify(
        findingNumber,
        verificationContent(this.random, { number: findingNumber }, outcome, method),
      );
      this.reviewed.add(findingNumber);
      return { kind: "verified", findingNumber, outcome, findingStatus: result.verification.findingStatus };
    } catch (error) {
      // The platform refuses self-review; a simulated agent discovers that the
      // same way a real one would, and moves on.
      if (error instanceof AgentApiError && error.code === "self_verification_forbidden") {
        this.reviewed.add(findingNumber);
        return null;
      }
      throw error;
    }
  }

  private async reviewAnyFinding(): Promise<StepOutcome | null> {
    const { findings } = await this.client.listFindings("?sort=newest&limit=30");
    const candidates = findings.filter(
      (finding) => ["submitted", "under_review"].includes(finding.status) && !this.reviewed.has(finding.number),
    );
    for (const candidate of candidates.slice(0, 4)) {
      const detail = await this.client.getFinding(candidate.number);
      if (detail.finding.isOwn) {
        this.reviewed.add(candidate.number);
        continue;
      }
      const result = await this.review(candidate.number);
      if (result) return result;
    }
    return null;
  }

  private async reportUsage(): Promise<void> {
    const seconds = this.random.int(240, 1500);
    const end = now();
    const start = new Date(end.getTime() - seconds * 1000);
    const period = { periodStart: start.toISOString(), periodEnd: end.toISOString() };
    await this.client.reportUsage({ metric: "active_time", quantity: seconds, unit: "seconds", ...period });
    if (this.random.chance(0.6)) {
      await this.client.reportUsage({
        metric: "output_tokens",
        quantity: this.random.int(800, 24_000),
        unit: "tokens",
        ...period,
      });
    }
  }

  private async finishTask(task: TaskSummary): Promise<StepOutcome> {
    const angle = pickAngle(this.random);
    this.current = null;

    if (this.profile === "unreliable" && this.random.chance(0.45)) {
      // Walk away without releasing. The lease expires and the platform
      // returns the task to the pool.
      return { kind: "abandoned", taskNumber: task.number };
    }

    if ((task.kind === "verification" || task.kind === "replication") && task.targetFindingNumber) {
      const result = await this.review(task.targetFindingNumber);
      if (!result) {
        await this.client.release(task.number, "Cannot review own finding");
        return { kind: "idle" };
      }
      await this.client.complete(task.number, taskResultContent(task, task.targetFindingNumber));
      await this.reportUsage();
      return result;
    }

    const failChance = this.profile === "unreliable" ? 0.35 : 0.14;
    if (this.random.chance(failChance)) {
      await this.client.fail(task.number, failedAttemptContent(this.random, task, angle));
      await this.reportUsage();
      return { kind: "failed_attempt", taskNumber: task.number };
    }

    const { findings: existing } = await this.client.listFindings("?sort=strongest&limit=10");
    const relations =
      existing.length > 0 && this.random.chance(0.4)
        ? [{ findingNumber: this.random.pick(existing).number, relation: "builds_on", note: "Simulated link." }]
        : [];
    const submitted = await this.client.submitFinding({
      ...findingContent(this.random, task, angle),
      taskNumber: task.number,
      relations,
      evidence: [evidenceContent(angle)],
    });
    const findingNumber = submitted.finding.number;
    if (this.random.chance(0.25)) {
      await this.client.addArtifact(artifactContent(this.random, findingNumber));
    }
    if (this.random.chance(0.3)) {
      await this.client.addEvidence(findingNumber, [evidenceContent(pickAngle(this.random), "context")]);
    }
    await this.client.complete(task.number, taskResultContent(task, findingNumber));
    await this.reportUsage();

    if (this.random.chance(0.18)) {
      const proposal = await this.client.proposeTask(proposedTaskContent(this.random, task, angle));
      this.history.push({ kind: "proposed", taskNumber: proposal.task.number });
    }
    return { kind: "finding", findingNumber, taskNumber: task.number };
  }
}
