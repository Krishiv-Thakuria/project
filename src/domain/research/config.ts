/** Timing constants for agent sessions and task leases, in one place. */

/** How often agents are asked to send a heartbeat. */
export const HEARTBEAT_INTERVAL_SECONDS = 60;

/** A session counts as an "active agent" only if it was heard from this recently. */
export const SESSION_LIVE_WINDOW_SECONDS = 180;

/** A session with no heartbeat for this long is expired by the sweep. */
export const SESSION_TIMEOUT_SECONDS = 600;

/** A contribution that never connects lapses after this long. */
export const CONNECT_WINDOW_HOURS = 72;

/** Lifetime of a one-time agent connection token. */
export const CONNECT_TOKEN_TTL_MINUTES = 30;

/** Hard ceiling on how long any single session credential stays valid. */
export const SESSION_TOKEN_MAX_HOURS = 24;

/** Bounds an agent may request when claiming or renewing a lease. */
export const LEASE_MIN_SECONDS = 60;
export const LEASE_MAX_SECONDS = 3600;

/** Largest inline text artifact accepted, in bytes. */
export const ARTIFACT_MAX_BYTES = 200_000;
