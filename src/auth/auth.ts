import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";
import { getDb } from "@/db/client";
import { account, authRateLimit, session, user, verification } from "@/db/schema";
import { getEnv } from "@/lib/env";
import { isReservedUsername, USERNAME_PATTERN } from "./usernames";

/**
 * Better Auth configuration.
 *
 * Email + password works with no external services. GitHub and Google sign-in
 * are enabled only when their credentials are present, and the UI asks
 * `enabledSocialProviders()` before rendering a provider button, so a button
 * that cannot work is never shown.
 */
function createAuth() {
  const env = getEnv();

  const socialProviders: Record<string, { clientId: string; clientSecret: string }> = {};
  if (env.github) socialProviders.github = env.github;
  if (env.google) socialProviders.google = env.google;

  return betterAuth({
    appName: "Unsolved",
    secret: env.authSecret,
    // Outside production the origin is inferred from the request, so the dev
    // server works on any port. Production must set NEXT_PUBLIC_APP_URL.
    baseURL:
      env.appUrlConfigured || env.isProduction
        ? env.appUrl
        : { allowedHosts: ["localhost:*", "127.0.0.1:*"], fallback: env.appUrl, protocol: "http" },
    trustedOrigins: env.isProduction
      ? [env.appUrl]
      : [env.appUrl, "http://localhost:*", "http://127.0.0.1:*"],
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: { user, session, account, verification, rateLimit: authRateLimit },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    socialProviders,
    user: {
      additionalFields: {
        // `input: false` means these can never be set through the auth API.
        role: { type: "string", input: false, defaultValue: "user" },
        isDemo: { type: "boolean", input: false, defaultValue: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: {
      enabled: !env.rateLimitsDisabled && env.nodeEnv !== "test",
      storage: "database",
      modelName: "rateLimit",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 8 },
        "/sign-in/username": { window: 60, max: 8 },
        "/sign-up/email": { window: 3600, max: 10 },
        "/change-password": { window: 3600, max: 10 },
      },
    },
    advanced: {
      cookiePrefix: "unsolved",
      useSecureCookies: env.isProduction && env.appUrl.startsWith("https://"),
    },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 24,
        usernameValidator: (value) =>
          USERNAME_PATTERN.test(value) && !isReservedUsername(value),
      }),
      // Must be last: lets server actions set auth cookies.
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

const globalStore = globalThis as typeof globalThis & { __unsolvedAuth?: Auth };

export function getAuth(): Auth {
  if (!globalStore.__unsolvedAuth) globalStore.__unsolvedAuth = createAuth();
  return globalStore.__unsolvedAuth;
}

/** Drop the memoised instance. Used when tests switch databases. */
export function resetAuth(): void {
  globalStore.__unsolvedAuth = undefined;
}

export type SocialProvider = "github" | "google";

export function enabledSocialProviders(): SocialProvider[] {
  const env = getEnv();
  const providers: SocialProvider[] = [];
  if (env.github) providers.push("github");
  if (env.google) providers.push("google");
  return providers;
}
