/** Pure text helpers. Safe to import from client components. */

/** URL slug from a title: lowercase ASCII words joined by hyphens. */
export function slugify(input: string, maxLength = 72): string {
  const slug = input
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= maxLength) return slug || "question";
  const cut = slug.slice(0, maxLength);
  const lastHyphen = cut.lastIndexOf("-");
  return (lastHyphen > 24 ? cut.slice(0, lastHyphen) : cut).replace(/-+$/g, "");
}

/** Canonical form used for duplicate detection: case, punctuation and spacing removed. */
export function normalizeForComparison(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function trigrams(input: string): Set<string> {
  const normalized = `  ${normalizeForComparison(input)} `;
  const grams = new Set<string>();
  for (let i = 0; i < normalized.length - 2; i += 1) {
    grams.add(normalized.slice(i, i + 3));
  }
  return grams;
}

/**
 * Trigram Jaccard similarity in [0, 1]. Mirrors what pg_trgm computes, so the
 * same threshold can be reasoned about in SQL and in tests.
 */
export function trigramSimilarity(a: string, b: string): number {
  const left = trigrams(a);
  const right = trigrams(b);
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const gram of left) if (right.has(gram)) shared += 1;
  return shared / (left.size + right.size - shared);
}

export function truncate(input: string, maxLength: number): string {
  const clean = input.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  const cut = clean.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:\u2013\u2014-]+$/, "")}\u2026`;
}

/** Collapse runs of blank lines and trim; preserves intentional paragraphs. */
export function tidyMultiline(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
