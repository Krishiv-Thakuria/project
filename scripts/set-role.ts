/**
 * Grant or remove a staff role:
 *   pnpm user:role <email-or-username> <user|moderator|admin>
 *
 * Roles are deliberately not assignable from the web app by anyone but an
 * existing administrator, and never from an environment variable, so the
 * first administrator is created here by someone with database access.
 */
import { eq, or } from "drizzle-orm";
import { closeDatabase, getDb } from "../src/db/client";
import { auditLog, user, USER_ROLES, type UserRole } from "../src/db/schema";
import { loadEnvFiles, resolveDatabase } from "./lib/database";

async function main(): Promise<void> {
  const [identifier, role] = process.argv.slice(2);
  if (!identifier || !role || !USER_ROLES.includes(role as UserRole)) {
    console.error(`Usage: pnpm user:role <email-or-username> <${USER_ROLES.join("|")}>`);
    process.exit(1);
  }
  loadEnvFiles();
  const database = await resolveDatabase();
  try {
    const db = getDb();
    const handle = identifier.toLowerCase().replace(/^@/, "");
    const [person] = await db
      .select({ id: user.id, email: user.email, username: user.username, role: user.role })
      .from(user)
      .where(or(eq(user.email, identifier.toLowerCase()), eq(user.username, handle)));
    if (!person) {
      console.error(`No account found for "${identifier}". Sign up in the app first.`);
      process.exitCode = 1;
      return;
    }
    await db.update(user).set({ role: role as UserRole, updatedAt: new Date() }).where(eq(user.id, person.id));
    await db.insert(auditLog).values({
      actorUserId: null,
      action: "role_changed_cli",
      subjectType: "user",
      subjectId: person.id,
      metadata: { from: person.role, to: role },
    });
    console.log(`${person.username ?? person.email}: ${person.role} -> ${role}`);
  } finally {
    await closeDatabase();
    await database.stop();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
