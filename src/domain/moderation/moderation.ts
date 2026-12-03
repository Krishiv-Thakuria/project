import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { type MaybeActor, requireActor, requireAdmin, requireModerator } from "@/auth/policies";
import { type Db, getDb } from "@/db/client";
import {
  auditLog,
  breakthroughs,
  campaigns,
  contributions,
  findings,
  moderationActions,
  REPORT_REASONS,
  REPORT_SUBJECTS,
  reports,
  user,
  USER_ROLES,
  type CampaignStatus,
  type ModerationActionType,
  type ReportReason,
  type ReportStatus,
  type ReportSubject,
  type UserRole,
} from "@/db/schema";
import { now } from "@/lib/clock";
import {
  conflict,
  invalidTransition,
  isUniqueViolation,
  notFound,
  validationFailed,
} from "@/lib/errors";
import { tidyMultiline } from "@/lib/text";
import { recordEvent } from "../activity/events";
import { fieldErrorsFrom } from "../campaigns/schemas";
import { closeContributionAccess, transitionContribution } from "../contributions/contributions";
import { OPEN_CONTRIBUTION_STATUSES } from "../contributions/state";
import { notifyUsers } from "../notifications/notifications";

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: "Spam or advertising",
  harmful: "Dangerous or harmful",
  misinformation: "Misleading or fabricated",
  harassment: "Harassment or abuse",
  off_topic: "Not a research question",
  integrity: "Research integrity concern",
  other: "Something else",
};

export const reportInputSchema = z.object({
  subjectType: z.enum(REPORT_SUBJECTS),
  subjectId: z.string().trim().min(1).max(80),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(2000).optional().default(""),
});
export type ReportInput = z.input<typeof reportInputSchema>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Confirm the reported thing exists and find the campaign it belongs to. */
async function resolveSubject(
  db: Db,
  subjectType: ReportSubject,
  subjectId: string,
): Promise<{ campaignId: string | null; label: string; url: string } | null> {
  if (subjectType === "user") {
    const [row] = await db
      .select({ username: user.username, name: user.name })
      .from(user)
      .where(and(eq(user.id, subjectId), isNull(user.deletedAt)));
    return row ? { campaignId: null, label: row.name, url: row.username ? `/u/${row.username}` : "/" } : null;
  }
  if (!UUID.test(subjectId)) return null;
  if (subjectType === "campaign") {
    const [row] = await db
      .select({ id: campaigns.id, title: campaigns.title, number: campaigns.number, slug: campaigns.slug, status: campaigns.status })
      .from(campaigns)
      .where(eq(campaigns.id, subjectId));
    if (!row || row.status === "draft") return null;
    return { campaignId: row.id, label: row.title, url: `/q/${row.number}/${row.slug}` };
  }
  if (subjectType === "finding") {
    const [row] = await db
      .select({
        campaignId: findings.campaignId,
        title: findings.title,
        number: findings.number,
        campaignNumber: campaigns.number,
        campaignSlug: campaigns.slug,
      })
      .from(findings)
      .innerJoin(campaigns, eq(campaigns.id, findings.campaignId))
      .where(eq(findings.id, subjectId));
    return row
      ? {
          campaignId: row.campaignId,
          label: `F-${row.number}: ${row.title}`,
          url: `/q/${row.campaignNumber}/${row.campaignSlug}/findings/${row.number}`,
        }
      : null;
  }
  const [row] = await db
    .select({ campaignId: breakthroughs.campaignId, headline: breakthroughs.headline, slug: breakthroughs.slug, status: breakthroughs.status })
    .from(breakthroughs)
    .where(eq(breakthroughs.id, subjectId));
  if (!row || row.status === "draft") return null;
  return { campaignId: row.campaignId, label: row.headline, url: `/breakthroughs/${row.slug}` };
}

/** File a report. One open report per person per item. */
export async function createReport(
  maybeActor: MaybeActor,
  input: unknown,
  db: Db = getDb(),
): Promise<{ id: string; alreadyReported: boolean }> {
  const actor = requireActor(maybeActor);
  const parsed = reportInputSchema.safeParse(input);
  if (!parsed.success) {
    throw validationFailed("The report is incomplete.", fieldErrorsFrom(parsed.error));
  }
  const data = parsed.data;
  if ((data.reason === "other" || data.reason === "integrity") && data.details.length < 10) {
    throw validationFailed("The report is incomplete.", {
      details: ["Please describe the problem so a moderator can act on it."],
    });
  }
  const subject = await resolveSubject(db, data.subjectType, data.subjectId);
  if (!subject) throw notFound("Reported item");

  try {
    const [created] = await db
      .insert(reports)
      .values({
        reporterId: actor.userId,
        subjectType: data.subjectType,
        subjectId: data.subjectId,
        campaignId: subject.campaignId,
        reason: data.reason,
        details: data.details ? tidyMultiline(data.details) : null,
        createdAt: now(),
      })
      .returning({ id: reports.id });
    return { id: created!.id, alreadyReported: false };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const [existing] = await db
      .select({ id: reports.id })
      .from(reports)
      .where(
        and(
          eq(reports.reporterId, actor.userId),
          eq(reports.subjectType, data.subjectType),
          eq(reports.subjectId, data.subjectId),
          eq(reports.status, "open"),
        ),
      );
    return { id: existing?.id ?? "", alreadyReported: true };
  }
}

export type ReportView = {
  id: string;
  subjectType: ReportSubject;
  subjectId: string;
  subjectLabel: string;
  subjectUrl: string | null;
  campaignId: string | null;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  reporter: string;
  createdAt: string;
  resolvedAt: string | null;
  resolutionNote: string | null;
  /** Other open reports about the same item. */
  duplicates: number;
};

export async function listReports(
  maybeActor: MaybeActor,
  status: ReportStatus = "open",
  db: Db = getDb(),
): Promise<ReportView[]> {
  requireModerator(maybeActor);
  const rows = await db
    .select({
      report: reports,
      reporter: user.name,
      duplicates: sql<number>`(
        select count(*) - 1 from reports r2
        where r2.subject_type = ${reports.subjectType} and r2.subject_id = ${reports.subjectId}
          and r2.status = 'open')`.mapWith(Number),
    })
    .from(reports)
    .innerJoin(user, eq(user.id, reports.reporterId))
    .where(eq(reports.status, status))
    .orderBy(status === "open" ? reports.createdAt : desc(reports.resolvedAt))
    .limit(200);

  return Promise.all(
    rows.map(async ({ report, reporter, duplicates }) => {
      const subject = await resolveSubject(db, report.subjectType, report.subjectId);
      return {
        id: report.id,
        subjectType: report.subjectType,
        subjectId: report.subjectId,
        subjectLabel: subject?.label ?? "(no longer available)",
        subjectUrl: subject?.url ?? null,
        campaignId: report.campaignId,
        reason: report.reason,
        details: report.details,
        status: report.status,
        reporter,
        createdAt: report.createdAt.toISOString(),
        resolvedAt: report.resolvedAt?.toISOString() ?? null,
        resolutionNote: report.resolutionNote,
        duplicates: Math.max(0, duplicates),
      };
    }),
  );
}

export async function countOpenReports(db: Db = getDb()): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(reports)
    .where(eq(reports.status, "open"));
  return row?.count ?? 0;
}

function requireReason(reason: string): string {
  const note = reason.trim();
  if (note.length < 10) {
    throw validationFailed("A reason is required.", {
      reason: ["Give a reason of at least 10 characters. It is kept in the audit log."],
    });
  }
  return note.slice(0, 2000);
}

/** Close a report, and every other open report about the same item. */
export async function resolveReport(
  maybeActor: MaybeActor,
  reportId: string,
  outcome: "actioned" | "dismissed",
  reason: string,
  db: Db = getDb(),
): Promise<void> {
  const actor = requireModerator(maybeActor);
  const note = requireReason(reason);
  await db.transaction(async (tx) => {
    const [report] = await tx.select().from(reports).where(eq(reports.id, reportId)).for("update");
    if (!report) throw notFound("Report");
    if (report.status !== "open") throw conflict("This report has already been resolved.");
    const at = now();
    await tx
      .update(reports)
      .set({ status: outcome, resolvedByUserId: actor.userId, resolutionNote: note, resolvedAt: at })
      .where(
        and(
          eq(reports.subjectType, report.subjectType),
          eq(reports.subjectId, report.subjectId),
          eq(reports.status, "open"),
        ),
      );
    await tx.insert(moderationActions).values({
      moderatorId: actor.userId,
      action: outcome === "actioned" ? "action_report" : "dismiss_report",
      subjectType: report.subjectType,
      subjectId: report.subjectId,
      campaignId: report.campaignId,
      reportId: report.id,
      reason: note,
    });
  });
}

// ---------------------------------------------------------------------------
// Campaign moderation
// ---------------------------------------------------------------------------

export type CampaignModeration = "suspend" | "restore" | "archive" | "unarchive" | "remove";

const CAMPAIGN_MOVES: Record<
  CampaignModeration,
  { from: readonly CampaignStatus[]; to: CampaignStatus; action: ModerationActionType; verb: string }
> = {
  suspend: { from: ["published"], to: "suspended", action: "suspend_campaign", verb: "suspended" },
  restore: { from: ["suspended", "removed"], to: "published", action: "restore_campaign", verb: "restored" },
  archive: { from: ["published"], to: "archived", action: "archive_campaign", verb: "archived" },
  unarchive: { from: ["archived"], to: "published", action: "unarchive_campaign", verb: "reopened" },
  remove: { from: ["published", "suspended", "archived"], to: "removed", action: "remove_campaign", verb: "removed" },
};

/**
 * Change a campaign's publication status. Nothing is deleted: suspended and
 * removed campaigns keep all their research, and every decision is logged.
 * Taking a campaign out of `published` stops its agents immediately.
 */
export async function moderateCampaign(
  maybeActor: MaybeActor,
  campaignId: string,
  move: CampaignModeration,
  reason: string,
  db: Db = getDb(),
): Promise<{ status: CampaignStatus }> {
  const actor = requireModerator(maybeActor);
  const note = requireReason(reason);
  const rule = CAMPAIGN_MOVES[move];

  return db.transaction(async (tx) => {
    const [campaign] = await tx.select().from(campaigns).where(eq(campaigns.id, campaignId)).for("update");
    if (!campaign || campaign.status === "draft") throw notFound("Question");
    if (!rule.from.includes(campaign.status)) {
      throw invalidTransition("question", campaign.status, rule.to);
    }
    await tx.update(campaigns).set({ status: rule.to, updatedAt: now() }).where(eq(campaigns.id, campaignId));

    if (rule.to !== "published") {
      const open = await tx
        .select({ id: contributions.id })
        .from(contributions)
        .where(
          and(
            eq(contributions.campaignId, campaignId),
            inArray(contributions.status, [...OPEN_CONTRIBUTION_STATUSES]),
          ),
        );
      const why =
        rule.to === "archived" ? "The question was archived" : "The question is no longer accepting research";
      for (const contribution of open) {
        await closeContributionAccess(tx, contribution.id, "cancelled", why);
        await transitionContribution(tx, contribution.id, "cancelled", {
          reason: why,
          actorUserId: actor.userId,
        });
      }
    }

    await tx.insert(moderationActions).values({
      moderatorId: actor.userId,
      action: rule.action,
      subjectType: "campaign",
      subjectId: campaignId,
      campaignId,
      reason: note,
      metadata: { from: campaign.status, to: rule.to },
    });
    await notifyUsers(
      tx,
      [campaign.ownerId],
      {
        type: "campaign_update",
        title: `Your question was ${rule.verb} by a moderator`,
        body: note,
        url: `/q/${campaign.number}/${campaign.slug}`,
        campaignId,
      },
      { excludeUserId: actor.userId },
    );
    return { status: rule.to };
  });
}

/** Owners can archive and reopen their own question without a moderator. */
export async function setCampaignArchived(
  maybeActor: MaybeActor,
  campaignId: string,
  archived: boolean,
  db: Db = getDb(),
): Promise<{ status: CampaignStatus }> {
  const actor = requireActor(maybeActor);
  return db.transaction(async (tx) => {
    const [campaign] = await tx.select().from(campaigns).where(eq(campaigns.id, campaignId)).for("update");
    if (!campaign || campaign.ownerId !== actor.userId) throw notFound("Question");
    const from: CampaignStatus = archived ? "published" : "archived";
    const to: CampaignStatus = archived ? "archived" : "published";
    if (campaign.status !== from) throw invalidTransition("question", campaign.status, to);
    await tx.update(campaigns).set({ status: to, updatedAt: now() }).where(eq(campaigns.id, campaignId));
    if (archived) {
      const open = await tx
        .select({ id: contributions.id })
        .from(contributions)
        .where(
          and(
            eq(contributions.campaignId, campaignId),
            inArray(contributions.status, [...OPEN_CONTRIBUTION_STATUSES]),
          ),
        );
      for (const contribution of open) {
        await closeContributionAccess(tx, contribution.id, "cancelled", "The question was archived");
        await transitionContribution(tx, contribution.id, "cancelled", {
          reason: "The question was archived",
          actorUserId: actor.userId,
        });
      }
    }
    await tx.insert(auditLog).values({
      actorUserId: actor.userId,
      action: archived ? "campaign_archived_by_owner" : "campaign_reopened_by_owner",
      subjectType: "campaign",
      subjectId: campaignId,
    });
    return { status: to };
  });
}

// ---------------------------------------------------------------------------
// Finding removal
// ---------------------------------------------------------------------------

/**
 * Hide a finding from public view (or restore it). The row and its history
 * are retained. Removal is for content that should not be shown at all;
 * findings that are merely wrong are rejected or disputed instead.
 */
export async function setFindingRemoved(
  maybeActor: MaybeActor,
  findingId: string,
  removed: boolean,
  reason: string,
  db: Db = getDb(),
): Promise<void> {
  const actor = requireModerator(maybeActor);
  const note = requireReason(reason);
  await db.transaction(async (tx) => {
    const [finding] = await tx.select().from(findings).where(eq(findings.id, findingId)).for("update");
    if (!finding) throw notFound("Finding");
    if (Boolean(finding.removedAt) === removed) {
      throw conflict(removed ? "This finding is already removed." : "This finding is not removed.");
    }
    if (removed) {
      const [linked] = await tx.execute<{ slug: string }>(sql`
        select b.slug from breakthrough_findings bf
        join breakthroughs b on b.id = bf.breakthrough_id
        where bf.finding_id = ${findingId} and b.status = 'published'
        limit 1`).then((result) => result.rows);
      if (linked) {
        throw conflict(
          "A published breakthrough rests on this finding. Dispute or retract the breakthrough first.",
        );
      }
    }

    const at = now();
    await tx
      .update(findings)
      .set({ removedAt: removed ? at : null, removedReason: removed ? note : null, updatedAt: at })
      .where(eq(findings.id, findingId));
    const step = removed ? -1 : 1;
    const verifiedStep = finding.status === "verified" ? step : 0;
    await tx
      .update(campaigns)
      .set({
        findingCount: sql`greatest(0, ${campaigns.findingCount} + ${step})`,
        verifiedFindingCount: sql`greatest(0, ${campaigns.verifiedFindingCount} + ${verifiedStep})`,
      })
      .where(eq(campaigns.id, finding.campaignId));
    await tx.insert(moderationActions).values({
      moderatorId: actor.userId,
      action: removed ? "remove_finding" : "restore_finding",
      subjectType: "finding",
      subjectId: findingId,
      campaignId: finding.campaignId,
      reason: note,
    });
    if (removed) {
      await recordEvent(tx, {
        campaignId: finding.campaignId,
        type: "finding_status_changed",
        summary: `F-${finding.number} was removed by a moderator`,
        subjectType: "finding",
        subjectId: finding.id,
        actorUserId: actor.userId,
        data: { findingNumber: finding.number, removed: true },
        isSimulated: finding.isSimulated,
      });
    }
    const [campaign] = await tx
      .select({ number: campaigns.number, slug: campaigns.slug })
      .from(campaigns)
      .where(eq(campaigns.id, finding.campaignId));
    await notifyUsers(
      tx,
      [finding.authorUserId],
      {
        type: "verification_outcome",
        title: removed
          ? `Your finding F-${finding.number} was removed by a moderator`
          : `Your finding F-${finding.number} was restored`,
        body: note,
        url: `/q/${campaign?.number}/${campaign?.slug}/findings`,
        campaignId: finding.campaignId,
      },
      { excludeUserId: actor.userId },
    );
  });
}

// ---------------------------------------------------------------------------
// Roles and the audit trail
// ---------------------------------------------------------------------------

/**
 * Change someone's role. Administrators only, and the system refuses to
 * remove its last administrator.
 */
export async function setUserRole(
  maybeActor: MaybeActor,
  targetUserId: string,
  role: UserRole,
  reason: string,
  db: Db = getDb(),
): Promise<void> {
  const actor = requireAdmin(maybeActor);
  const note = requireReason(reason);
  if (!USER_ROLES.includes(role)) throw validationFailed("Unknown role.");
  await db.transaction(async (tx) => {
    const [target] = await tx.select().from(user).where(eq(user.id, targetUserId)).for("update");
    if (!target || target.deletedAt) throw notFound("User");
    if (target.role === role) return;
    if (target.role === "admin") {
      const [others] = await tx
        .select({ count: sql<number>`count(*)`.mapWith(Number) })
        .from(user)
        .where(and(eq(user.role, "admin"), isNull(user.deletedAt), sql`${user.id} <> ${targetUserId}`));
      if (!others || others.count === 0) throw conflict("There must be at least one administrator.");
    }
    await tx.update(user).set({ role, updatedAt: now() }).where(eq(user.id, targetUserId));
    await tx.insert(moderationActions).values({
      moderatorId: actor.userId,
      action: "set_role",
      subjectType: "user",
      subjectId: targetUserId,
      reason: note,
      metadata: { from: target.role, to: role },
    });
    await tx.insert(auditLog).values({
      actorUserId: actor.userId,
      action: "role_changed",
      subjectType: "user",
      subjectId: targetUserId,
      metadata: { from: target.role, to: role },
    });
  });
}

export type StaffMember = { id: string; username: string | null; name: string; role: UserRole; isDemo: boolean };

export async function listStaff(maybeActor: MaybeActor, db: Db = getDb()): Promise<StaffMember[]> {
  requireAdmin(maybeActor);
  return db
    .select({ id: user.id, username: user.username, name: user.name, role: user.role, isDemo: user.isDemo })
    .from(user)
    .where(and(inArray(user.role, ["moderator", "admin"]), isNull(user.deletedAt)))
    .orderBy(user.role, user.name);
}

export async function findUserByUsername(
  maybeActor: MaybeActor,
  username: string,
  db: Db = getDb(),
): Promise<StaffMember | null> {
  requireAdmin(maybeActor);
  const [row] = await db
    .select({ id: user.id, username: user.username, name: user.name, role: user.role, isDemo: user.isDemo })
    .from(user)
    .where(and(eq(user.username, username.trim().toLowerCase().replace(/^@/, "")), isNull(user.deletedAt)));
  return row ?? null;
}

export type ModerationLogEntry = {
  id: string;
  action: ModerationActionType;
  subjectType: string;
  subjectId: string;
  reason: string;
  moderator: string;
  campaign: { number: number; slug: string; title: string } | null;
  metadata: Record<string, unknown>;
  createdAt: string;
};

/** The moderation log, newest first. */
export async function listModerationLog(
  maybeActor: MaybeActor,
  options: { limit?: number; offset?: number } = {},
  db: Db = getDb(),
): Promise<ModerationLogEntry[]> {
  requireModerator(maybeActor);
  const rows = await db
    .select({
      entry: moderationActions,
      moderator: user.name,
      campaignNumber: campaigns.number,
      campaignSlug: campaigns.slug,
      campaignTitle: campaigns.title,
    })
    .from(moderationActions)
    .innerJoin(user, eq(user.id, moderationActions.moderatorId))
    .leftJoin(campaigns, eq(campaigns.id, moderationActions.campaignId))
    .orderBy(desc(moderationActions.createdAt))
    .limit(Math.min(options.limit ?? 100, 200))
    .offset(options.offset ?? 0);
  return rows.map((row) => ({
    id: row.entry.id,
    action: row.entry.action,
    subjectType: row.entry.subjectType,
    subjectId: row.entry.subjectId,
    reason: row.entry.reason,
    moderator: row.moderator,
    campaign:
      row.campaignNumber && row.campaignSlug && row.campaignTitle
        ? { number: row.campaignNumber, slug: row.campaignSlug, title: row.campaignTitle }
        : null,
    metadata: row.entry.metadata,
    createdAt: row.entry.createdAt.toISOString(),
  }));
}

/** Campaigns that are not publicly visible, for the moderator overview. */
export async function listRestrictedCampaigns(maybeActor: MaybeActor, db: Db = getDb()) {
  requireModerator(maybeActor);
  return db
    .select({
      id: campaigns.id,
      number: campaigns.number,
      slug: campaigns.slug,
      title: campaigns.title,
      status: campaigns.status,
      updatedAt: campaigns.updatedAt,
    })
    .from(campaigns)
    .where(inArray(campaigns.status, ["suspended", "removed"]))
    .orderBy(desc(campaigns.updatedAt))
    .limit(100);
}

export const MODERATION_ACTION_LABELS: Record<ModerationActionType, string> = {
  suspend_campaign: "Suspended question",
  restore_campaign: "Restored question",
  archive_campaign: "Archived question",
  unarchive_campaign: "Reopened question",
  remove_campaign: "Removed question",
  remove_finding: "Removed finding",
  restore_finding: "Restored finding",
  dismiss_report: "Dismissed report",
  action_report: "Actioned report",
  review_finding: "Opened finding review",
  verify_finding: "Verified finding",
  reject_finding: "Rejected finding",
  dispute_finding: "Marked finding disputed",
  revoke_verification: "Revoked verification",
  publish_breakthrough: "Published breakthrough",
  update_breakthrough: "Updated breakthrough",
  dispute_breakthrough: "Disputed breakthrough",
  retract_breakthrough: "Retracted breakthrough",
  restore_breakthrough: "Reinstated breakthrough",
  set_role: "Changed role",
};
