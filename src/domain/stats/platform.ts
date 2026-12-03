import { sql } from "drizzle-orm";
import { type Db, getDb } from "@/db/client";
import { addDays, addSeconds, now as clockNow } from "@/lib/clock";
import { SESSION_LIVE_WINDOW_SECONDS } from "../research/config";

/**
 * Platform-wide figures for the homepage. Every number is computed from
 * database records at request time; nothing here is hardcoded or estimated.
 */
export type PlatformStats = {
  questions: number;
  /** Published questions with research activity in the last seven days. */
  activeCampaigns: number;
  /** Distinct people whose agent has connected at least once. */
  contributors: number;
  activeAgents: number;
  recordedSeconds: number;
  findings: number;
  verifiedFindings: number;
  breakthroughs: number;
  /** True when any counted record came from demo accounts or the simulator. */
  includesSimulated: boolean;
};

export async function getPlatformStats(db: Db = getDb()): Promise<PlatformStats> {
  const reference = clockNow();
  const liveSince = addSeconds(reference, -SESSION_LIVE_WINDOW_SECONDS).toISOString();
  const weekAgo = addDays(reference, -7).toISOString();

  const result = await db.execute<{
    questions: string;
    active_campaigns: string;
    contributors: string;
    active_agents: string;
    recorded_seconds: string;
    findings: string;
    verified_findings: string;
    breakthroughs: string;
    simulated: boolean;
  }>(sql`
    select
      (select count(*) from campaigns where status = 'published') as questions,
      (select count(*) from campaigns c where c.status = 'published' and exists (
         select 1 from activity_events e
         where e.campaign_id = c.id and e.created_at > ${weekAgo}::timestamptz
           and e.type not in ('campaign_published', 'campaign_updated'))) as active_campaigns,
      (select count(distinct co.user_id) from contributions co
         join campaigns c on c.id = co.campaign_id
         where co.first_connected_at is not null and c.status in ('published', 'archived')) as contributors,
      (select count(*) from agent_sessions s
         join campaigns c on c.id = s.campaign_id
         where s.status = 'active' and s.last_heartbeat_at > ${liveSince}::timestamptz
           and c.status = 'published') as active_agents,
      (select coalesce(sum(recorded_seconds), 0) from campaigns
         where status in ('published', 'archived')) as recorded_seconds,
      (select count(*) from findings f join campaigns c on c.id = f.campaign_id
         where f.removed_at is null and c.status in ('published', 'archived')) as findings,
      (select count(*) from findings f join campaigns c on c.id = f.campaign_id
         where f.removed_at is null and f.status = 'verified'
           and c.status in ('published', 'archived')) as verified_findings,
      (select count(*) from breakthroughs where status = 'published') as breakthroughs,
      (exists (select 1 from agent_sessions where is_simulated)
        or exists (select 1 from findings where is_simulated)) as simulated
  `);
  const row = result.rows[0]!;
  return {
    questions: Number(row.questions),
    activeCampaigns: Number(row.active_campaigns),
    contributors: Number(row.contributors),
    activeAgents: Number(row.active_agents),
    recordedSeconds: Number(row.recorded_seconds),
    findings: Number(row.findings),
    verifiedFindings: Number(row.verified_findings),
    breakthroughs: Number(row.breakthroughs),
    includesSimulated: Boolean(row.simulated),
  };
}
