import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getEnv } from "@/lib/env";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Either the pooled database or an open transaction. */
export type Db = Database | Transaction;

type Connection = { pool: Pool; db: Database; url: string };

// Survives hot reloads in development so we do not leak connection pools.
const globalStore = globalThis as typeof globalThis & {
  __unsolvedDb?: Connection;
};

function connect(url: string): Connection {
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
  });
  // Without a listener, an idle client error would crash the process.
  pool.on("error", (error) => {
    console.error("[db] idle client error", error.message);
  });
  return { pool, db: drizzle(pool, { schema }), url };
}

export function getDb(): Database {
  if (!globalStore.__unsolvedDb) {
    globalStore.__unsolvedDb = connect(getEnv().databaseUrl);
  }
  return globalStore.__unsolvedDb.db;
}

export function getPool(): Pool {
  getDb();
  return globalStore.__unsolvedDb!.pool;
}

/** Point the process at a specific database. Used by scripts and tests. */
export async function configureDatabase(url: string): Promise<Database> {
  if (globalStore.__unsolvedDb?.url === url) return globalStore.__unsolvedDb.db;
  await closeDatabase();
  globalStore.__unsolvedDb = connect(url);
  return globalStore.__unsolvedDb.db;
}

export async function closeDatabase(): Promise<void> {
  const current = globalStore.__unsolvedDb;
  globalStore.__unsolvedDb = undefined;
  if (current) await current.pool.end();
}

export { schema };
