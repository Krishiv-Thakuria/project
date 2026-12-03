import { z } from "zod";

/**
 * Centralised, validated environment access.
 *
 * Every variable is documented in `.env.example`. Nothing here is exposed to
 * the browser except values explicitly prefixed with NEXT_PUBLIC_.
 */

/** Connection string for the embedded development Postgres started by `pnpm dev`. */
export const EMBEDDED_DATABASE = {
  host: "127.0.0.1",
  port: 54329,
  user: "unsolved",
  password: "unsolved",
  database: "unsolved",
  dataDir: ".data/postgres",
} as const;

export const EMBEDDED_DATABASE_URL = `postgres://${EMBEDDED_DATABASE.user}:${EMBEDDED_DATABASE.password}@${EMBEDDED_DATABASE.host}:${EMBEDDED_DATABASE.port}/${EMBEDDED_DATABASE.database}`;

const DEV_ONLY_SECRET = "dev-only-secret-do-not-use-in-production-0000";

const booleanFlag = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((value) => value === "true" || value === "1");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1).optional(),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  NEXT_PUBLIC_APP_URL: z.url().optional(),
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  AGENT_CONNECT_ENABLED: booleanFlag,
  DISABLE_RATE_LIMITS: booleanFlag,
});

export type Env = {
  nodeEnv: "development" | "test" | "production";
  isProduction: boolean;
  databaseUrl: string;
  authSecret: string;
  appUrl: string;
  /** True when NEXT_PUBLIC_APP_URL was set explicitly. */
  appUrlConfigured: boolean;
  github: { clientId: string; clientSecret: string } | null;
  google: { clientId: string; clientSecret: string } | null;
  cronSecret: string | null;
  /**
   * Whether contributors can mint agent connection tokens from the UI.
   * Off by default in production until a real agent connector ships.
   */
  agentConnectEnabled: boolean;
  /** Test-only escape hatch so automated suites are not throttled. */
  rateLimitsDisabled: boolean;
};

let cached: Env | null = null;

export function getEnv(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Invalid environment configuration: ${z.prettifyError(parsed.error)}`,
    );
  }
  const raw = parsed.data;
  const isProduction = raw.NODE_ENV === "production";

  // `next build` evaluates server modules without a deployment environment, so
  // production requirements are enforced lazily at first real use instead.
  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";

  if (isProduction && !isBuildPhase) {
    const missing: string[] = [];
    if (!raw.DATABASE_URL) missing.push("DATABASE_URL");
    if (!raw.BETTER_AUTH_SECRET) missing.push("BETTER_AUTH_SECRET");
    if (missing.length > 0) {
      throw new Error(
        `Missing required production environment variables: ${missing.join(", ")}. See .env.example.`,
      );
    }
  }

  const pair = (id?: string, secret?: string) =>
    id && secret ? { clientId: id, clientSecret: secret } : null;

  cached = {
    nodeEnv: raw.NODE_ENV,
    isProduction,
    databaseUrl: raw.DATABASE_URL ?? EMBEDDED_DATABASE_URL,
    authSecret: raw.BETTER_AUTH_SECRET ?? DEV_ONLY_SECRET,
    appUrl: (raw.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, ""),
    appUrlConfigured: Boolean(raw.NEXT_PUBLIC_APP_URL),
    github: pair(raw.GITHUB_CLIENT_ID, raw.GITHUB_CLIENT_SECRET),
    google: pair(raw.GOOGLE_CLIENT_ID, raw.GOOGLE_CLIENT_SECRET),
    cronSecret: raw.CRON_SECRET ?? null,
    agentConnectEnabled: raw.AGENT_CONNECT_ENABLED || !isProduction,
    rateLimitsDisabled: raw.DISABLE_RATE_LIMITS,
  };
  return cached;
}

/** Reset the memoised environment. Only used by tests. */
export function resetEnvCache(): void {
  cached = null;
}

/**
 * The development simulator and demo data are strictly non-production.
 * This is deliberately not configurable through an environment variable.
 */
export function isSimulatorEnabled(): boolean {
  return process.env.NODE_ENV !== "production";
}
