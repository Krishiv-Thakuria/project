import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import type { Actor } from "@/auth/policies";
import { type Db } from "@/db/client";
import { account, agentSessions, researchTasks, user, type VerificationMethod } from "@/db/schema";
import { setFollow, setVote } from "@/domain/campaigns/engagement";
import { reviewTask } from "@/domain/research/tasks";
import { decideFinding, listReviewQueue } from "@/domain/verification/verification";
import { addMinutes, setClock } from "@/lib/clock";
import { isDomainError } from "@/lib/errors";
import { assertSimulatorEnabled } from "@/simulator/guard";
import { createRandom } from "@/simulator/random";
import { runSimulation } from "@/simulator/run";
import { ensureDemoContributors } from "@/simulator/setup";
import { inProcessTransport } from "@/simulator/transport";
import type { SeededQuestion } from "./index";

/**
 * Development-only demonstration data.
 *
 * Everything created here is marked: accounts carry `isDemo`, and every
 * session, finding, review and event produced by the simulator carries
 * `isSimulated`. The interface shows those marks. No breakthroughs are
 * seeded: an empty Breakthroughs page is the honest starting state.
 */

/** Sign-in accounts for local development. Documented in the README. */
export const DEMO_PASSWORD = "unsolved-demo";
export const DEMO_LOGINS = [
  { id: "demo-login-user", email: "demo@unsolved.test", username: "demo", name: "Demo User", role: "user" },
  { id: "demo-login-moderator", email: "moderator@unsolved.test", username: "demo_moderator", name: "Demo Moderator", role: "moderator" },
  { id: "demo-login-admin", email: "admin@unsolved.test", username: "demo_admin", name: "Demo Admin", role: "admin" },
] as const;

/** Extra demonstration accounts that only vote and follow. Names are invented. */
const DEMO_READERS = [
  "Maya Lindholm", "Tomas Ferreira", "Yuki Arai", "Noor Rahman", "Piotr Zielinski", "Sana Qureshi",
  "Oluwaseun Adeyemi", "Marta Kowal", "Rafael Nunes", "Aiko Mori", "Dmitri Volkov", "Lucia Bianchi",
  "Hamid Safi", "Greta Olsen", "Kwame Mensah", "Elif Demir", "Santiago Rojas", "Priya Nair",
  "Callum Fraser", "Zofia Nowak", "Tariq Aziz", "Linnea Berg", "Mateo Alvarez", "Amara Diallo",
  "Henrik Sund", "Yara Haddad", "Bao Tran", "Sofia Petrova", "Idris Bello", "Camille Laurent",
  "Arjun Mehta", "Nadia Karimi",
] as const;

async function ensureLogins(db: Db, at: Date): Promise<void> {
  const password = await hashPassword(DEMO_PASSWORD);
  for (const login of DEMO_LOGINS) {
    const inserted = await db
      .insert(user)
      .values({
        id: login.id,
        name: login.name,
        email: login.email,
        emailVerified: true,
        username: login.username,
        displayUsername: login.username,
        role: login.role,
        isDemo: true,
        createdAt: at,
        updatedAt: at,
      })
      .onConflictDoNothing()
      .returning({ id: user.id });
    if (inserted.length > 0) {
      await db.insert(account).values({
        id: randomUUID(),
        accountId: login.id,
        providerId: "credential",
        userId: login.id,
        password,
        createdAt: at,
        updatedAt: at,
      });
    }
  }
}

async function ensureReaders(db: Db, at: Date): Promise<string[]> {
  const rows = DEMO_READERS.map((name, index) => {
    const handle = `demo_${name.split(" ")[0]!.toLowerCase()}${index + 1}`;
    return {
      id: `demo-reader-${index + 1}`,
      name,
      email: `${handle}@demo.invalid`,
      emailVerified: false,
      username: handle,
      displayUsername: handle,
      isDemo: true,
      createdAt: at,
      updatedAt: at,
    };
  });
  await db.insert(user).values(rows).onConflictDoNothing();
  return rows.map((row) => row.id);
}

export async function seedDemo(
  db: Db,
  questions: SeededQuestion[],
  log: (message: string) => void,
): Promise<string> {
  assertSimulatorEnabled();
  const realNow = new Date();

  const [already] = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(agentSessions)
    .where(eq(agentSessions.isSimulated, true));
  if ((already?.count ?? 0) > 0) {
    log("demo: simulated activity already present, skipping");
    return "demo data already present";
  }

  const oldest = new Date(realNow.getTime() - 40 * 86_400_000);
  await ensureLogins(db, oldest);
  const contributors = await ensureDemoContributors(db);
  const readers = await ensureReaders(db, oldest);
  const audience = [...readers, ...contributors.map((person) => person.id), DEMO_LOGINS[0].id];
  const random = createRandom("unsolved-demo-seed");

  // --- Votes and follows, spread between publication and now -----------------
  let votes = 0;
  try {
    for (const { id, publishedAt, question } of questions) {
      const target = Math.min(audience.length, Math.max(0, (question.demo?.votes ?? 3) - 1));
      const shuffled = [...audience].sort(() => random.next() - 0.5).slice(0, target);
      const span = Math.max(60_000, realNow.getTime() - publishedAt.getTime() - 60_000);
      for (const userId of shuffled) {
        // Skew toward the first days after publication, as real attention does.
        const offset = Math.pow(random.next(), 1.8) * span;
        setClock(new Date(publishedAt.getTime() + offset));
        const actor: Actor = { userId, role: "user" };
        await setVote(actor, id, true, db);
        if (random.chance(0.35)) await setFollow(actor, id, true, db);
        votes += 1;
      }
    }
  } finally {
    setClock(null);
  }
  log(`demo: ${votes} votes from ${audience.length} demonstration accounts`);

  // --- Simulated research, in waves ------------------------------------------
  const transport = inProcessTransport();
  let sessions = 0;
  let findings = 0;
  let reviews = 0;
  for (const { number, publishedAt, question } of questions) {
    const demo = question.demo;
    if (!demo?.agents || !demo.steps) continue;
    const ageMs = realNow.getTime() - publishedAt.getTime();
    const waves = Math.max(1, Math.min(3, Math.floor(demo.ageDays / 2) + 1));
    const roundsPerWave = Math.max(2, Math.ceil(demo.steps / waves));
    for (let wave = 0; wave < waves; wave += 1) {
      // Waves start at evenly spaced points; the last one is recent.
      const fraction = waves === 1 ? 0.35 : 0.15 + (0.8 * wave) / (waves - 1);
      const waveLengthMs = roundsPerWave * demo.agents * 3 * 60_000;
      const latestStart = Math.max(10 * 60_000, ageMs - waveLengthMs - 5 * 60_000);
      let cursor = new Date(publishedAt.getTime() + Math.min(latestStart, Math.max(10 * 60_000, fraction * ageMs)));
      setClock(cursor);
      try {
        const report = await runSimulation({
          campaignNumber: number,
          agents: wave === 0 ? demo.agents : Math.max(2, demo.agents - 1),
          steps: roundsPerWave,
          seed: `demo-seed:${wave}`,
          transport,
          leaseSeconds: 3600,
          ending: "complete",
          onStep: () => {
            // One to four simulated minutes pass between agent actions.
            cursor = addMinutes(cursor, 1 + random.int(0, 3));
            if (cursor.getTime() > realNow.getTime() - 30_000) cursor = new Date(realNow.getTime() - 30_000);
            setClock(cursor);
          },
        });
        sessions += report.agents.length;
        findings += report.counts.finding + report.counts.hypothesis;
        reviews += report.counts.verified;
      } finally {
        setClock(null);
      }
    }
  }
  log(`demo: ${sessions} simulated sessions, ${findings} placeholder findings, ${reviews} simulated reviews`);

  // --- A demonstration moderator works through part of the review queue ------
  const moderator: Actor = { userId: DEMO_LOGINS[1].id, role: "moderator" };
  const queue = await listReviewQueue(moderator, db);
  const methods: VerificationMethod[] = [
    "reproduction",
    "expert_review",
    "primary_source_corroboration",
    "formal_proof_check",
    "independent_derivation",
    "assumption_audit",
    "benchmark",
  ];
  let verified = 0;
  let rejected = 0;
  setClock(new Date(realNow.getTime() - 20 * 60_000));
  try {
    for (const [index, item] of queue.entries()) {
      if (index % 3 === 2) continue; // leave some waiting, so the queue is not empty
      if (item.status === "disputed" && index % 2 === 0) {
        await decideFinding(
          moderator,
          item.findingId,
          { decision: "reject", reason: "Demonstration only: a simulated moderator decision on simulated data." },
          db,
        );
        rejected += 1;
        continue;
      }
      if (item.status !== "corroborated") continue;
      for (const method of methods) {
        try {
          await decideFinding(
            moderator,
            item.findingId,
            {
              decision: "verify",
              method,
              reason: "Demonstration only: a simulated moderator decision on simulated data. This is not a real verification.",
            },
            db,
          );
          verified += 1;
          break;
        } catch (error) {
          // The field's standard is not met with this method; try the next.
          if (!isDomainError(error) || error.code !== "forbidden") throw error;
        }
      }
    }

    // Accept a share of submitted task results so progress bars have something to show.
    const submitted = await db
      .select({ id: researchTasks.id })
      .from(researchTasks)
      .where(eq(researchTasks.status, "submitted"))
      .orderBy(researchTasks.createdAt);
    let accepted = 0;
    for (const [index, task] of submitted.entries()) {
      if (index % 5 === 4) continue;
      await reviewTask(moderator, task.id, "verified", "Demonstration only: simulated acceptance of a simulated result.", db);
      accepted += 1;
    }
    log(`demo: moderator verified ${verified}, rejected ${rejected}, accepted ${accepted} task results (all simulated)`);
  } finally {
    setClock(null);
  }

  return `${votes} demo votes, ${sessions} simulated sessions, ${findings} placeholder findings`;
}
