import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { normalizeForComparison } from "./text";

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Hash of the normalised parts, used for exact-match duplicate detection. */
export function contentHash(...parts: string[]): string {
  return sha256(parts.map(normalizeForComparison).join("\u241f"));
}

/** Stable hash of a JSON-serialisable value with sorted object keys. */
export function stableHash(value: unknown): string {
  return sha256(stableStringify(value));
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
