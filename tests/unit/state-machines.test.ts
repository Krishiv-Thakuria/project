import { describe, expect, test } from "vitest";
import { assertContributionTransition, canTransitionContribution, CONTRIBUTION_TRANSITIONS, isTerminalContributionStatus } from "@/domain/contributions/state";
import { assertFindingTransition, AUTOMATIC_FINDING_TARGETS, canTransitionFinding, FINDING_TRANSITIONS } from "@/domain/memory/finding-state";
import { assertTaskTransition, canTransitionTask, TASK_TRANSITIONS } from "@/domain/research/task-state";
import { DomainError } from "@/lib/errors";

describe("contribution state machine", () => {
  test("a new contribution is pending and cannot jump to completed", () => {
    expect(canTransitionContribution("pending_connection", "active")).toBe(true);
    expect(canTransitionContribution("pending_connection", "completed")).toBe(false);
    expect(canTransitionContribution("pending_connection", "paused")).toBe(false);
  });
  test("terminal states have no exits", () => {
    for (const status of ["completed", "cancelled", "failed", "expired"] as const) {
      expect(isTerminalContributionStatus(status)).toBe(true);
      expect(CONTRIBUTION_TRANSITIONS[status]).toHaveLength(0);
    }
  });
  test("illegal transitions throw a typed error", () => {
    expect(() => assertContributionTransition("completed", "active")).toThrowError(DomainError);
    try {
      assertContributionTransition("completed", "active");
    } catch (error) {
      expect((error as DomainError).code).toBe("invalid_state_transition");
      expect((error as DomainError).status).toBe(409);
    }
  });
});

describe("task state machine", () => {
  test("happy path and reopening", () => {
    expect(canTransitionTask("available", "claimed")).toBe(true);
    expect(canTransitionTask("claimed", "in_progress")).toBe(true);
    expect(canTransitionTask("in_progress", "submitted")).toBe(true);
    expect(canTransitionTask("submitted", "verified")).toBe(true);
    expect(canTransitionTask("expired", "available")).toBe(true);
  });
  test("work cannot be accepted without a submission", () => {
    expect(canTransitionTask("available", "verified")).toBe(false);
    expect(canTransitionTask("claimed", "verified")).toBe(false);
    expect(() => assertTaskTransition("available", "submitted")).toThrowError(DomainError);
    expect(TASK_TRANSITIONS.verified).toHaveLength(0);
  });
});

describe("finding state machine", () => {
  test("nothing reaches verified without passing review states", () => {
    expect(canTransitionFinding("hypothesis", "verified")).toBe(false);
    expect(canTransitionFinding("submitted", "verified")).toBe(false);
    expect(canTransitionFinding("rejected", "verified")).toBe(false);
    expect(canTransitionFinding("corroborated", "verified")).toBe(true);
    expect(() => assertFindingTransition("submitted", "verified")).toThrowError(DomainError);
  });
  test("verification records alone can never produce verified", () => {
    expect(AUTOMATIC_FINDING_TARGETS).not.toContain("verified");
  });
  test("verification can be withdrawn but the record is never deleted", () => {
    expect(FINDING_TRANSITIONS.verified).toEqual(expect.arrayContaining(["disputed", "rejected"]));
  });
});
