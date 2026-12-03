import { eq, inArray } from "drizzle-orm";
import type { Actor } from "@/auth/policies";
import { type Db, getDb } from "@/db/client";
import { campaigns, user } from "@/db/schema";
import { publishCampaign } from "@/domain/campaigns/campaigns";
import { createTask } from "@/domain/research/tasks";
import { addMinutes, now, setClock } from "@/lib/clock";
import { getEnv } from "@/lib/env";
import { seedDemo } from "./demo";
import { HISTORY_SCIENCE_QUESTIONS } from "./questions-history-science";
import { MATH_QUESTIONS } from "./questions-math";
import { SOCIETY_QUESTIONS } from "./questions-society";
import { seedReference } from "./reference";
import type { SeedQuestion } from "./types";

export type SeedOptions = {
  /** Categories and verification standards only. */
  referenceOnly?: boolean;
  /** Add clearly labelled demonstration accounts and activity. Refused in production. */
  demo?: boolean;
  log?: (message: string) => void;
};

/**
 * The account that owns the launch questions. It is a real, labelled
 * editorial account, not a demonstration user, and it cannot sign in.
 */
export const EDITORS = {
  id: "seed-editors",
  username: "editors",
  name: "Unsolved editors",
  email: "editors@unsolved.invalid",
} as const;

export const SEED_QUESTIONS: SeedQuestion[] = [
  ...MATH_QUESTIONS,
  ...HISTORY_SCIENCE_QUESTIONS,
  ...SOCIETY_QUESTIONS,
];

export type SeededQuestion = {
  id: string;
  number: number;
  publishedAt: Date;
  question: SeedQuestion;
};

async function ensureEditors(db: Db): Promise<Actor> {
  const at = now();
  await db
    .insert(user)
    .values({
      id: EDITORS.id,
      name: EDITORS.name,
      email: EDITORS.email,
      username: EDITORS.username,
      displayUsername: EDITORS.username,
      emailVerified: false,
      createdAt: at,
      updatedAt: at,
    })
    .onConflictDoNothing();
  return { userId: EDITORS.id, role: "user" };
}

/**
 * Publish the launch questions and their task graphs. Safe to run again:
 * questions that already exist (matched by title) are left alone.
 */
async function seedQuestions(db: Db, backdate: boolean, log: (message: string) => void): Promise<SeededQuestion[]> {
  const editor = await ensureEditors(db);
  const existing = await db
    .select({ id: campaigns.id, number: campaigns.number, title: campaigns.title, publishedAt: campaigns.publishedAt })
    .from(campaigns)
    .where(
      inArray(
        campaigns.title,
        SEED_QUESTIONS.map((question) => question.title),
      ),
    );
  const byTitle = new Map(existing.map((row) => [row.title, row]));

  // Oldest first, so question numbers follow publication order.
  const ordered = backdate
    ? [...SEED_QUESTIONS].sort((a, b) => (b.demo?.ageDays ?? 0) - (a.demo?.ageDays ?? 0))
    : SEED_QUESTIONS;
  const realNow = new Date();
  const seeded: SeededQuestion[] = [];
  let created = 0;

  try {
    for (const [index, question] of ordered.entries()) {
      const found = byTitle.get(question.title);
      if (found?.number && found.publishedAt) {
        seeded.push({ id: found.id, number: found.number, publishedAt: found.publishedAt, question });
        continue;
      }
      // Spread publication over the past weeks in development so the feed has
      // a believable shape; in production every question is simply "now".
      const publishedAt = backdate
        ? new Date(realNow.getTime() - (question.demo?.ageDays ?? 1) * 86_400_000 - ((index * 37) % 600) * 60_000)
        : realNow;
      setClock(publishedAt);
      const published = await publishCampaign(
        editor,
        {
          title: question.title,
          description: question.description,
          categorySlug: question.category,
          whyItMatters: question.whyItMatters,
          knownSoFar: question.knownSoFar,
          previousAttempts: question.previousAttempts,
          suggestedApproaches: question.suggestedApproaches,
          successCriteria: question.successCriteria,
          sources: question.sources,
          goalResearchHours: question.goalResearchHours ?? null,
        },
        { publishedAt },
        db,
      );

      const numbers = new Map<string, number>();
      for (const [position, task] of question.tasks.entries()) {
        setClock(addMinutes(publishedAt, 2 + position));
        const replicated = (task.replicate ?? 1) > 1;
        const createdTask = await createTask(
          editor,
          published.id,
          {
            kind: task.kind ?? "task",
            title: task.title,
            description: task.description,
            acceptanceCriteria: task.acceptanceCriteria,
            parentNumber: task.parent ? numbers.get(task.parent) : undefined,
            dependsOn: (task.dependsOn ?? []).map((key) => {
              const number = numbers.get(key);
              if (!number) throw new Error(`Seed task "${task.key}" depends on unknown task "${key}".`);
              return number;
            }),
            priority: task.priority ?? 50,
            claimMode: replicated ? "replicated" : "exclusive",
            requiredSubmissions: task.replicate ?? 1,
            leaseSeconds: 1800,
          },
          db,
        );
        numbers.set(task.key, createdTask.number);
      }
      // Creating tasks is housekeeping, not research progress.
      await db.update(campaigns).set({ lastActivityAt: publishedAt }).where(eq(campaigns.id, published.id));
      seeded.push({ id: published.id, number: published.number, publishedAt, question });
      created += 1;
    }
  } finally {
    setClock(null);
  }
  log(`questions: ${created} published, ${seeded.length - created} already present`);
  return seeded;
}

export async function runSeed(options: SeedOptions = {}): Promise<string> {
  const log = options.log ?? (() => {});
  const db = getDb();
  const env = getEnv();
  if (options.demo && env.isProduction) {
    throw new Error("Demonstration data is never seeded in production. Run with --no-demo.");
  }

  const categoryCount = await seedReference(db);
  log(`categories: ${categoryCount}`);
  if (options.referenceOnly) return `${categoryCount} categories`;

  const demo = options.demo === true;
  const questions = await seedQuestions(db, demo, log);
  if (!demo) return `${categoryCount} categories, ${questions.length} questions`;

  const summary = await seedDemo(db, questions, log);
  return `${categoryCount} categories, ${questions.length} questions, ${summary}`;
}
