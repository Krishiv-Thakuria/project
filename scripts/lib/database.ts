import { existsSync, mkdirSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Client } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { EMBEDDED_DATABASE } from "../../src/lib/env";

/**
 * Local database bootstrap used by `pnpm dev`, the db scripts and the test
 * suites. When DATABASE_URL is set the embedded server is never started.
 */

export type EmbeddedOptions = {
  dataDir?: string;
  port?: number;
  database?: string;
  /** Print Postgres server output. Off by default. */
  verbose?: boolean;
};

export type RunningDatabase = {
  url: string;
  /** True when this process started the server and must stop it. */
  owned: boolean;
  stop: () => Promise<void>;
};

const projectRoot = path.resolve(import.meta.dirname, "../..");

function isPortOpen(port: number, host = "127.0.0.1"): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const finish = (open: boolean) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(800);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

function connectionUrl(port: number, database: string): string {
  const { user, password, host } = EMBEDDED_DATABASE;
  return `postgres://${user}:${password}@${host}:${port}/${database}`;
}

async function ensureDatabaseExists(port: number, database: string): Promise<void> {
  const admin = new Client({ connectionString: connectionUrl(port, "postgres") });
  await admin.connect();
  try {
    const existing = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [
      database,
    ]);
    if (existing.rowCount === 0) {
      // Identifier comes from our own constants, never from user input.
      await admin.query(`CREATE DATABASE "${database.replace(/"/g, "")}"`);
    }
  } finally {
    await admin.end();
  }
}

/**
 * Start the embedded Postgres server, or attach to it if another process
 * (usually `pnpm dev`) already has it running.
 */
export async function startEmbeddedDatabase(
  options: EmbeddedOptions = {},
): Promise<RunningDatabase> {
  const port = options.port ?? EMBEDDED_DATABASE.port;
  const database = options.database ?? EMBEDDED_DATABASE.database;
  const dataDir = path.resolve(projectRoot, options.dataDir ?? EMBEDDED_DATABASE.dataDir);
  const url = connectionUrl(port, database);

  if (await isPortOpen(port)) {
    await ensureDatabaseExists(port, database);
    return { url, owned: false, stop: async () => {} };
  }

  mkdirSync(path.dirname(dataDir), { recursive: true });
  const server = new EmbeddedPostgres({
    databaseDir: dataDir,
    port,
    user: EMBEDDED_DATABASE.user,
    password: EMBEDDED_DATABASE.password,
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: options.verbose ? (message) => console.log(`[postgres] ${message}`) : () => {},
    onError: (message) => {
      const text = String(message instanceof Error ? message.message : message);
      // Postgres writes routine startup notices to stderr.
      if (options.verbose || /FATAL|PANIC/.test(text)) console.error(`[postgres] ${text.trim()}`);
    },
  });

  if (!existsSync(path.join(dataDir, "PG_VERSION"))) {
    await server.initialise();
  }
  await server.start();
  await ensureDatabaseExists(port, database);

  let stopped = false;
  return {
    url,
    owned: true,
    stop: async () => {
      if (stopped) return;
      stopped = true;
      await server.stop();
    },
  };
}

/** Resolve the database to use: DATABASE_URL if provided, else embedded. */
export async function resolveDatabase(options: EmbeddedOptions = {}): Promise<RunningDatabase> {
  const external = process.env.DATABASE_URL;
  if (external) {
    return { url: external, owned: false, stop: async () => {} };
  }
  const running = await startEmbeddedDatabase(options);
  process.env.DATABASE_URL = running.url;
  return running;
}

export async function runMigrations(url: string): Promise<void> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await migrate(drizzle(client), {
      migrationsFolder: path.join(projectRoot, "drizzle"),
    });
  } finally {
    await client.end();
  }
}

/** Drop everything in the database. Refuses to run against production. */
export async function dropAllObjects(url: string): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to reset a database when NODE_ENV=production.");
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("DROP SCHEMA IF EXISTS public CASCADE");
    await client.query("DROP SCHEMA IF EXISTS drizzle CASCADE");
    await client.query("CREATE SCHEMA public");
  } finally {
    await client.end();
  }
}

export function loadEnvFiles(): void {
  for (const file of [".env.local", ".env"]) {
    const full = path.join(projectRoot, file);
    if (existsSync(full)) {
      try {
        process.loadEnvFile(full);
      } catch {
        // A malformed env file should not stop local tooling.
      }
    }
  }
}

export { projectRoot };
