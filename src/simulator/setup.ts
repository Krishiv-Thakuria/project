import { and, eq, inArray } from "drizzle-orm";
import type { Actor } from "@/auth/policies";
import { type Db, getDb } from "@/db/client";
import { contributions, user } from "@/db/schema";
import { cancelContribution, createContribution } from "@/domain/contributions/contributions";
import { OPEN_CONTRIBUTION_STATUSES } from "@/domain/contributions/state";
import { mintConnectToken } from "@/integration/credentials";
import { now } from "@/lib/clock";
import { assertSimulatorEnabled } from "./guard";

/**
 * Demonstration accounts that own simulated agents. They are flagged
 * `isDemo`, have no password and cannot sign in. Their names are invented.
 */
export const DEMO_CONTRIBUTORS = [
  { username: "demo_ada", name: "Ada Okafor" },
  { username: "demo_bruno", name: "Bruno Reyes" },
  { username: "demo_chen", name: "Chen Wei" },
  { username: "demo_dalia", name: "Dalia Haddad" },
  { username: "demo_emeka", name: "Emeka Nwosu" },
  { username: "demo_freya", name: "Freya Lindqvist" },
  { username: "demo_goro", name: "Goro Tanaka" },
  { username: "demo_hana", name: "Hana Novak" },
  { username: "demo_ines", name: "Ines Moreau" },
  { username: "demo_jonas", name: "Jonas Weber" },
  { username: "demo_kavya", name: "Kavya Rao" },
  { username: "demo_leo", name: "Leo Martins" },
] as const;

export type DemoContributor = { id: string; username: string; name: string };

/** Create the demo accounts if they do not exist yet. */
export async function ensureDemoContributors(db: Db = getDb()): Promise<DemoContributor[]> {
  assertSimulatorEnabled();
  const at = now();
  await db
    .insert(user)
    .values(
      DEMO_CONTRIBUTORS.map((person) => ({
        id: `demo-${person.username}`,
        name: person.name,
        email: `${person.username}@demo.invalid`,
        emailVerified: false,
        username: person.username,
        displayUsername: person.username,
        isDemo: true,
        createdAt: at,
        updatedAt: at,
      })),
    )
    .onConflictDoNothing();
  const rows = await db
    .select({ id: user.id, username: user.username, name: user.name })
    .from(user)
    .where(
      and(
        eq(user.isDemo, true),
        inArray(
          user.username,
          DEMO_CONTRIBUTORS.map((person) => person.username),
        ),
      ),
    );
  const byName = new Map(rows.map((row) => [row.username, row]));
  return DEMO_CONTRIBUTORS.flatMap((person) => {
    const row = byName.get(person.username);
    return row ? [{ id: row.id, username: person.username, name: row.name }] : [];
  });
}

/**
 * Do what a contributor does in the web app: commit an agent to a question
 * and mint the connect token their connector will use. Uses the same domain
 * functions as the real UI, with the contribution flagged as simulated.
 */
export async function prepareSimulatedContribution(
  person: DemoContributor,
  campaignId: string,
  input: { provider: string; minutes: number; isPublic: boolean },
  db: Db = getDb(),
): Promise<{ contributionId: string; connectToken: string }> {
  assertSimulatorEnabled();
  const actor: Actor = { userId: person.id, role: "user" };

  // A demo account may still hold an open contribution from an earlier run.
  const open = await db
    .select({ id: contributions.id })
    .from(contributions)
    .where(
      and(
        eq(contributions.userId, person.id),
        eq(contributions.campaignId, campaignId),
        inArray(contributions.status, [...OPEN_CONTRIBUTION_STATUSES]),
      ),
    );
  for (const stale of open) await cancelContribution(actor, stale.id, db);

  const created = await createContribution(
    actor,
    campaignId,
    { provider: input.provider, limitKind: "duration", minutes: input.minutes, isPublic: input.isPublic },
    { isSimulated: true },
    db,
  );
  const token = await mintConnectToken(actor, created.id, db);
  return { contributionId: created.id, connectToken: token.token };
}
