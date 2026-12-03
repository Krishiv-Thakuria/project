import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createdAt, timestamptz, updatedAt } from "./columns";
import { userRole } from "./enums";

/**
 * Identity tables. Their shape is dictated by Better Auth (core + username
 * plugin); `role`, `isDemo` and `deletedAt` are application fields that
 * clients can never set directly.
 */
export const user = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    username: text("username"),
    displayUsername: text("display_username"),
    role: userRole("role").notNull().default("user"),
    /** Demonstration account created by the development seed or simulator. */
    isDemo: boolean("is_demo").notNull().default(false),
    /** Set when an account is anonymised. Rows are kept for provenance. */
    deletedAt: timestamptz("deleted_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("users_email_key").on(t.email),
    uniqueIndex("users_username_key").on(t.username),
    index("users_name_trgm_idx").using("gin", sql`${t.name} gin_trgm_ops`),
  ],
);

export const session = pgTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamptz("expires_at").notNull(),
    token: text("token").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("auth_sessions_token_key").on(t.token),
    index("auth_sessions_user_idx").on(t.userId),
  ],
);

export const account = pgTable(
  "auth_accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamptz("access_token_expires_at"),
    refreshTokenExpiresAt: timestamptz("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("auth_accounts_user_idx").on(t.userId),
    uniqueIndex("auth_accounts_provider_key").on(t.providerId, t.accountId),
  ],
);

export const verification = pgTable(
  "auth_verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_verifications_identifier_idx").on(t.identifier)],
);

/** Better Auth's own rate limiter (sign-in, sign-up, password endpoints). */
export const authRateLimit = pgTable(
  "auth_rate_limits",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    count: integer("count").notNull(),
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
  },
  (t) => [uniqueIndex("auth_rate_limits_key").on(t.key)],
);

/** Public profile details owned by the user. */
export const profiles = pgTable("profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  bio: text("bio"),
  website: text("website"),
  /** `identicon` (generated) or `provider` (image supplied by an OAuth provider). */
  avatarStyle: text("avatar_style").$type<"identicon" | "provider">().notNull().default("identicon"),
  /** Default visibility for new contributions; each contribution can override it. */
  contributionsPublicByDefault: boolean("contributions_public_by_default")
    .notNull()
    .default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const notificationPreferences = pgTable("notification_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  newFindings: boolean("new_findings").notNull().default(true),
  progress: boolean("progress").notNull().default(true),
  verificationOutcomes: boolean("verification_outcomes").notNull().default(true),
  contributionStatus: boolean("contribution_status").notNull().default(true),
  breakthroughs: boolean("breakthroughs").notNull().default(true),
  campaignUpdates: boolean("campaign_updates").notNull().default(true),
  updatedAt: updatedAt(),
});
