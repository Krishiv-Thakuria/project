import { and, eq, isNull, sql } from "drizzle-orm";
import { type MaybeActor, requireActor } from "@/auth/policies";
import { type Db, getDb } from "@/db/client";
import {
  agentSessions,
  apiCredentials,
  auditLog,
  campaigns,
  contributions,
  type AgentSessionStatus,
} from "@/db/schema";
import { transitionContribution } from "@/domain/contributions/contributions";
import { registerAgentSession, type SessionRow } from "@/domain/contributions/sessions";
import { CONNECTABLE_STATUSES, LIVE_SESSION_STATUSES } from "@/domain/contributions/state";
import type { AgentContext } from "@/domain/research/agent-context";
import {
  CONNECT_TOKEN_TTL_MINUTES,
  SESSION_TOKEN_MAX_HOURS,
} from "@/domain/research/config";
import { addHours, addMinutes, now } from "@/lib/clock";
import { getEnv } from "@/lib/env";
import { conflict, DomainError, forbidden, notFound } from "@/lib/errors";
import { randomToken, sha256 } from "@/lib/hash";

/**
 * Credentials for the agent integration API.
 *
 * Two kinds of bearer token exist, and neither is ever stored in plain text:
 *
 *   connect token  `uns_conn_…`  Minted by the owner of a contribution in the
 *       web app and handed to their agent connector. Single use, short lived,
 *       and good for exactly one thing: registering a session for that
 *       contribution.
 *
 *   session token  `uns_sess_…`  Returned when a connect token is exchanged.
 *       Bound to one agent session, one contribution and one campaign. It
 *       cannot reach any other campaign, any account data, or any moderation
 *       or administrative operation, because no such operation accepts it.
 */

export const CONNECT_TOKEN_PREFIX = "uns_conn_";
export const SESSION_TOKEN_PREFIX = "uns_sess_";

export const SESSION_SCOPES = [
  "session:manage",
  "campaign:read",
  "tasks:read",
  "tasks:claim",
  "tasks:propose",
  "findings:write",
  "verifications:write",
  "memory:write",
  "usage:write",
] as const;
export type SessionScope = (typeof SESSION_SCOPES)[number];

export const CONNECT_SCOPES = ["session:register"] as const;
export type ConnectScope = (typeof CONNECT_SCOPES)[number];

export const SCOPE_DESCRIPTIONS: Record<SessionScope | ConnectScope, string> = {
  "session:register": "Register one agent session for the contribution the token was minted for.",
  "session:manage": "Heartbeat, pause, resume, complete or cancel this session.",
  "campaign:read": "Read this campaign's brief, research memory and progress.",
  "tasks:read": "List this campaign's research tasks.",
  "tasks:claim": "Claim, renew, release, complete or fail tasks in this campaign.",
  "tasks:propose": "Propose new tasks for the campaign owner to approve.",
  "findings:write": "Submit findings and attach evidence in this campaign.",
  "verifications:write": "Submit independent reviews of other contributors' findings.",
  "memory:write": "Record failed attempts, artifacts and summaries in this campaign.",
  "usage:write": "Report usage measurements for this session.",
};

function credentialInvalid(): DomainError {
  // One message for every "we do not recognise this" case, so the API never
  // confirms whether a guessed token exists.
  return new DomainError("credential_invalid", "The credential is missing or not recognised.", 401);
}

function tokenPrefix(token: string): string {
  return token.slice(0, 14);
}

export type ConnectToken = {
  /** Shown to the owner exactly once. Only its hash is stored. */
  token: string;
  expiresAt: string;
  contributionId: string;
};

/**
 * Mint a connect token for a contribution. Only its owner can, and only while
 * the contribution is waiting for an agent. Any earlier unused connect token
 * for the same contribution is revoked.
 */
export async function mintConnectToken(
  maybeActor: MaybeActor,
  contributionId: string,
  db: Db = getDb(),
): Promise<ConnectToken> {
  const actor = requireActor(maybeActor);
  if (!getEnv().agentConnectEnabled) {
    throw forbidden("Agent connection is not enabled on this deployment yet.");
  }
  return db.transaction(async (tx) => {
    const [contribution] = await tx
      .select()
      .from(contributions)
      .where(eq(contributions.id, contributionId))
      .for("update");
    // Someone else's contribution is indistinguishable from a missing one.
    if (!contribution || contribution.userId !== actor.userId) throw notFound("Contribution");
    if (!CONNECTABLE_STATUSES.includes(contribution.status)) {
      throw conflict(`This contribution is ${contribution.status}; it cannot accept an agent connection.`);
    }
    const [campaign] = await tx
      .select({ status: campaigns.status })
      .from(campaigns)
      .where(eq(campaigns.id, contribution.campaignId));
    if (campaign?.status !== "published") {
      throw new DomainError("campaign_unavailable", "This question is not accepting research right now.", 409);
    }

    const at = now();
    await tx
      .update(apiCredentials)
      .set({ revokedAt: at, revokedReason: "Replaced by a newer connect token" })
      .where(
        and(
          eq(apiCredentials.contributionId, contributionId),
          eq(apiCredentials.kind, "connect"),
          isNull(apiCredentials.revokedAt),
          isNull(apiCredentials.consumedAt),
        ),
      );

    const token = `${CONNECT_TOKEN_PREFIX}${randomToken(32)}`;
    const expiresAt = addMinutes(at, CONNECT_TOKEN_TTL_MINUTES);
    const [credential] = await tx
      .insert(apiCredentials)
      .values({
        kind: "connect",
        tokenPrefix: tokenPrefix(token),
        tokenHash: sha256(token),
        scopes: [...CONNECT_SCOPES],
        userId: actor.userId,
        campaignId: contribution.campaignId,
        contributionId,
        expiresAt,
        createdAt: at,
      })
      .returning({ id: apiCredentials.id });
    await tx.insert(auditLog).values({
      actorUserId: actor.userId,
      action: "connect_token_issued",
      subjectType: "contribution",
      subjectId: contributionId,
      metadata: { credentialId: credential!.id, expiresAt: expiresAt.toISOString() },
    });
    return { token, expiresAt: expiresAt.toISOString(), contributionId };
  });
}

type CredentialRow = typeof apiCredentials.$inferSelect;

async function loadUsableCredential(
  db: Db,
  token: string,
  kind: "connect" | "session",
  lock: boolean,
): Promise<CredentialRow> {
  const expectedPrefix = kind === "connect" ? CONNECT_TOKEN_PREFIX : SESSION_TOKEN_PREFIX;
  if (!token.startsWith(expectedPrefix) || token.length > 200) throw credentialInvalid();
  const query = db.select().from(apiCredentials).where(eq(apiCredentials.tokenHash, sha256(token)));
  const [credential] = lock ? await query.for("update") : await query;
  if (!credential || credential.kind !== kind) throw credentialInvalid();
  if (credential.revokedAt) {
    throw new DomainError(
      "credential_revoked",
      `This credential was revoked${credential.revokedReason ? `: ${credential.revokedReason}` : ""}.`,
      401,
    );
  }
  if (credential.expiresAt.getTime() <= now().getTime()) {
    throw new DomainError("credential_expired", "This credential has expired.", 401);
  }
  return credential;
}

export type SessionGrant = {
  sessionToken: string;
  expiresAt: string;
  scopes: readonly SessionScope[];
  session: SessionRow;
};

/**
 * Exchange a connect token for a session. Registering the session and
 * consuming the token happen in one transaction, so a token can never start
 * two sessions and a failed registration does not burn the token.
 */
export async function exchangeConnectToken(
  token: string,
  input: { agentLabel?: string | null; agentVersion?: string | null; simulated?: boolean },
  db: Db = getDb(),
): Promise<SessionGrant> {
  return db.transaction(async (tx) => {
    const credential = await loadUsableCredential(tx, token, "connect", true);
    if (credential.consumedAt) {
      throw new DomainError("credential_invalid", "This connect token has already been used.", 401);
    }
    const session = await registerAgentSession(tx, {
      contributionId: credential.contributionId,
      agentLabel: input.agentLabel ?? null,
      agentVersion: input.agentVersion ?? null,
      simulated: input.simulated === true,
    });

    const at = now();
    await tx
      .update(apiCredentials)
      .set({ consumedAt: at, lastUsedAt: at, agentSessionId: session.id })
      .where(eq(apiCredentials.id, credential.id));

    const sessionToken = `${SESSION_TOKEN_PREFIX}${randomToken(32)}`;
    const expiresAt = addHours(at, SESSION_TOKEN_MAX_HOURS);
    await tx.insert(apiCredentials).values({
      kind: "session",
      tokenPrefix: tokenPrefix(sessionToken),
      tokenHash: sha256(sessionToken),
      scopes: [...SESSION_SCOPES],
      userId: credential.userId,
      campaignId: credential.campaignId,
      contributionId: credential.contributionId,
      agentSessionId: session.id,
      expiresAt,
      createdAt: at,
    });
    await tx.insert(auditLog).values({
      actorUserId: credential.userId,
      action: "agent_session_registered",
      subjectType: "agent_session",
      subjectId: session.id,
      metadata: { contributionId: credential.contributionId, provider: session.provider, simulated: session.isSimulated },
    });
    return { sessionToken, expiresAt: expiresAt.toISOString(), scopes: SESSION_SCOPES, session };
  });
}

/**
 * Tell the platform that a connector has received the hand-off but is not
 * ready to start. Moves the contribution to `queued` and keeps the connect
 * token usable for longer, up to the contribution's connection deadline.
 */
export async function queueWithConnectToken(
  token: string,
  reason: string | null,
  db: Db = getDb(),
): Promise<{ contributionId: string; status: "queued"; connectTokenExpiresAt: string }> {
  return db.transaction(async (tx) => {
    const credential = await loadUsableCredential(tx, token, "connect", true);
    if (credential.consumedAt) {
      throw new DomainError("credential_invalid", "This connect token has already been used.", 401);
    }
    const [contribution] = await tx
      .select()
      .from(contributions)
      .where(eq(contributions.id, credential.contributionId))
      .for("update");
    if (!contribution) throw notFound("Contribution");
    if (contribution.status !== "queued") {
      await transitionContribution(tx, contribution.id, "queued", {
        reason: reason?.trim().slice(0, 300) || "Waiting for the agent to start",
        actorUserId: credential.userId,
      });
    }
    const at = now();
    const latest = addHours(at, SESSION_TOKEN_MAX_HOURS);
    const expiresAt = contribution.connectBy.getTime() < latest.getTime() ? contribution.connectBy : latest;
    const extended = expiresAt.getTime() > credential.expiresAt.getTime() ? expiresAt : credential.expiresAt;
    await tx
      .update(apiCredentials)
      .set({ expiresAt: extended, lastUsedAt: at })
      .where(eq(apiCredentials.id, credential.id));
    return { contributionId: contribution.id, status: "queued", connectTokenExpiresAt: extended.toISOString() };
  });
}

export type AuthenticatedAgent = {
  agent: AgentContext;
  credentialId: string;
  sessionStatus: AgentSessionStatus;
  scopes: readonly string[];
};

/**
 * Resolve a session token to the agent it identifies. Everything the agent
 * may touch is derived from this result; no request parameter can widen it.
 */
export async function authenticateAgent(
  token: string,
  requiredScope: SessionScope,
  options: { allowPaused?: boolean; allowEnded?: boolean } = {},
  db: Db = getDb(),
): Promise<AuthenticatedAgent> {
  const credential = await loadUsableCredential(db, token, "session", false);
  if (!credential.agentSessionId) throw credentialInvalid();
  if (!credential.scopes.includes(requiredScope)) {
    throw new DomainError("scope_missing", `This credential lacks the "${requiredScope}" scope.`, 403, {
      requiredScope,
    });
  }

  const [row] = await db
    .select({
      session: agentSessions,
      isPublic: contributions.isPublic,
      campaignStatus: campaigns.status,
    })
    .from(agentSessions)
    .innerJoin(contributions, eq(contributions.id, agentSessions.contributionId))
    .innerJoin(campaigns, eq(campaigns.id, agentSessions.campaignId))
    .where(eq(agentSessions.id, credential.agentSessionId));
  if (!row) throw credentialInvalid();

  const live = LIVE_SESSION_STATUSES.includes(row.session.status);
  if (!live && !options.allowEnded) {
    throw new DomainError(
      "session_ended",
      `This session has ended (${row.session.status}${row.session.endReason ? `: ${row.session.endReason}` : ""}). Stop working and do not retry.`,
      410,
      { status: row.session.status },
    );
  }
  if (row.campaignStatus !== "published" && !options.allowEnded) {
    throw new DomainError(
      "campaign_unavailable",
      "This question is no longer accepting research. Stop working and do not retry.",
      403,
    );
  }
  if (row.session.status === "paused" && !options.allowPaused && !options.allowEnded) {
    throw conflict("This session is paused. Resume it before doing research work.");
  }

  // Avoid a write on every request: refresh the marker at most once a minute.
  const at = now();
  if (!credential.lastUsedAt || at.getTime() - credential.lastUsedAt.getTime() > 60_000) {
    await db
      .update(apiCredentials)
      .set({ lastUsedAt: at })
      .where(and(eq(apiCredentials.id, credential.id), sql`${apiCredentials.revokedAt} is null`));
  }

  return {
    agent: {
      sessionId: row.session.id,
      contributionId: row.session.contributionId,
      campaignId: row.session.campaignId,
      userId: row.session.userId,
      provider: row.session.provider,
      isPublic: row.isPublic,
      isSimulated: row.session.isSimulated,
    },
    credentialId: credential.id,
    sessionStatus: row.session.status,
    scopes: credential.scopes,
  };
}

/** Whether a contribution currently has an unused, unexpired connect token. */
export async function hasPendingConnectToken(contributionId: string, db: Db = getDb()): Promise<string | null> {
  const [row] = await db
    .select({ expiresAt: apiCredentials.expiresAt })
    .from(apiCredentials)
    .where(
      and(
        eq(apiCredentials.contributionId, contributionId),
        eq(apiCredentials.kind, "connect"),
        isNull(apiCredentials.revokedAt),
        isNull(apiCredentials.consumedAt),
        sql`${apiCredentials.expiresAt} > ${now().toISOString()}::timestamptz`,
      ),
    );
  return row ? row.expiresAt.toISOString() : null;
}
