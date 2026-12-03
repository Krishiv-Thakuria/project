/** Helpers for reading untrusted route and query parameters. */

export type SearchParams = Record<string, string | string[] | undefined>;

export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Parse a positive integer, or return null for anything else. */
export function positiveInt(value: string | string[] | undefined, max = 2_000_000_000): number | null {
  const raw = firstParam(value);
  if (!raw || !/^\d{1,10}$/.test(raw)) return null;
  const parsed = Number(raw);
  return parsed >= 1 && parsed <= max ? parsed : null;
}

/** Build a path with a query string, leaving out empty values. */
export function withQuery(path: string, query: Record<string, string | number | null | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== null && value !== undefined && value !== "") params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | undefined | null): value is string {
  return !!value && UUID.test(value);
}
