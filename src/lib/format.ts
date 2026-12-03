/** Presentation helpers shared by server and client components. */

export const questionId = (number: number) => `Q-${number}`;
export const taskId = (number: number) => `T-${number}`;
export const findingId = (number: number) => `F-${number}`;

export function campaignPath(campaign: { number: number | null; slug: string | null }): string {
  return `/q/${campaign.number}/${campaign.slug}`;
}

export function compactNumber(value: number): string {
  if (value < 1000) return String(value);
  if (value < 10_000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  if (value < 1_000_000) return `${Math.round(value / 1000)}k`;
  return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
}

/** Recorded research time, e.g. "0m", "45m", "3.5h", "1,240h". */
export function formatResearchTime(seconds: number): string {
  if (seconds <= 0) return "0h";
  const minutes = seconds / 60;
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = minutes / 60;
  if (hours < 10) return `${hours.toFixed(1).replace(/\.0$/, "")}h`;
  return `${Math.round(hours).toLocaleString("en-US")}h`;
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = minutes / 60;
  return Number.isInteger(hours) ? `${hours} hr` : `${hours.toFixed(1)} hr`;
}

const UNITS: [limitSeconds: number, divisor: number, label: string][] = [
  [60, 1, "s"],
  [3600, 60, "m"],
  [86400, 3600, "h"],
  [86400 * 30, 86400, "d"],
  [86400 * 365, 86400 * 30, "mo"],
];

/** Compact relative time: "now", "42s", "3h", "5d", "4mo", "2y". */
export function relativeTime(date: Date | string, reference: Date = new Date()): string {
  const then = typeof date === "string" ? new Date(date) : date;
  const seconds = Math.max(0, Math.floor((reference.getTime() - then.getTime()) / 1000));
  if (seconds < 10) return "now";
  for (const [limit, divisor, label] of UNITS) {
    if (seconds < limit) return `${Math.floor(seconds / divisor)}${label}`;
  }
  return `${Math.floor(seconds / (86400 * 365))}y`;
}

export function formatDate(date: Date | string): string {
  const value = typeof date === "string" ? new Date(date) : date;
  return value.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatDateTime(date: Date | string): string {
  const value = typeof date === "string" ? new Date(date) : date;
  return `${value.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  })} UTC`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? singular : plural}`;
}
