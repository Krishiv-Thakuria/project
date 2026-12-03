import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Actor } from "@/auth/policies";
import { getDb } from "@/db/client";
import { categories, type UserRole, user } from "@/db/schema";
import { publishCampaign } from "@/domain/campaigns/campaigns";
import { createContribution } from "@/domain/contributions/contributions";
import { createTask } from "@/domain/research/tasks";
import { mintConnectToken } from "@/integration/credentials";
import { DomainError } from "@/lib/errors";
import { AgentApiError, AgentClient } from "@/simulator/client";
import { inProcessTransport, type Transport } from "@/simulator/transport";

let counter = 0;
const unique = () => `${Date.now().toString(36)}${(counter += 1).toString(36)}${randomUUID().slice(0, 6)}`;

export type TestUser = Actor & { username: string; name: string };

export async function makeUser(options: { role?: UserRole; isDemo?: boolean; name?: string } = {}): Promise<TestUser> {
  const tag = unique();
  const username = `t_${tag}`.slice(0, 24);
  const name = options.name ?? `Tester ${tag.slice(-5)}`;
  const [row] = await getDb()
    .insert(user)
    .values({
      id: randomUUID(),
      name,
      email: `${username}@example.test`,
      emailVerified: true,
      username,
      displayUsername: username,
      role: options.role ?? "user",
      isDemo: options.isDemo ?? false,
    })
    .returning();
  return { userId: row!.id, role: row!.role, username, name };
}

export function questionInput(overrides: Record<string, unknown> = {}) {
  const tag = unique();
  return {
    title: `Does integration test question ${tag} have an answer?`,
    description:
      "A question created by the integration suite. It needs a description long enough to pass validation, so here is a second sentence about nothing.",
    categorySlug: "mathematics",
    sources: [],
    goalResearchHours: null,
    ...overrides,
  };
}

export async function makeCampaign(owner: Actor, overrides: Record<string, unknown> = {}) {
  return publishCampaign(owner, questionInput(overrides), { draftId: null });
}

export async function categoryStandard(slug: string) {
  const [row] = await getDb().select().from(categories).where(eq(categories.slug, slug));
  return row!;
}

export async function makeTask(owner: Actor, campaignId: string, overrides: Record<string, unknown> = {}) {
  return createTask(owner, campaignId, { kind: "task", title: `Investigate angle ${unique()}`, description: "", ...overrides });
}

export const transport: Transport = inProcessTransport();

export type ConnectedAgent = { client: AgentClient; contributionId: string; sessionId: string; sessionToken: string; user: TestUser };

/** The full, real path an agent takes: contribution → one-time connect token → session. */
export async function connectAgent(
  person: TestUser,
  campaignId: string,
  options: { provider?: string; minutes?: number; isPublic?: boolean; simulated?: boolean } = {},
): Promise<ConnectedAgent> {
  const contribution = await createContribution(person, campaignId, {
    provider: options.provider ?? "codex",
    limitKind: "duration",
    minutes: options.minutes ?? 60,
    isPublic: options.isPublic ?? true,
  });
  const connect = await mintConnectToken(person, contribution.id);
  const client = new AgentClient(transport, `test:${unique()}`);
  const registered = await client.register(connect.token, {
    agentLabel: "integration-test-agent",
    agentVersion: "0",
    simulated: options.simulated ?? false,
  });
  return { client, contributionId: contribution.id, sessionId: registered.session.id, sessionToken: registered.sessionToken, user: person };
}

/** Resolve to the error code a promise rejects with, or null if it resolves. */
export async function errorCode(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    if (error instanceof DomainError || error instanceof AgentApiError) return error.code;
    throw error;
  }
}

export const findingInput = (overrides: Record<string, unknown> = {}) => {
  const tag = unique();
  return {
    title: `Test finding ${tag}`,
    summary: `A placeholder result written by the integration suite (${tag}).`,
    body: `Body text for ${tag}. It describes nothing real.`,
    methodology: "None. This is test data.",
    evidence: [{ kind: "other", stance: "supports", description: `Evidence item ${tag}` }],
    ...overrides,
  };
};
