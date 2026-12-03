import { describe, expect, test } from "vitest";
import { isReservedUsername, isValidUsername } from "@/auth/usernames";
import { contentHash, safeEqual, stableHash } from "@/lib/hash";
import { isUuid, positiveInt, withQuery } from "@/lib/params";
import { slugify, tidyMultiline, trigramSimilarity, truncate } from "@/lib/text";
import { isSafeExternalUrl, normalizeExternalUrl, safeRedirectPath } from "@/lib/urls";

describe("external URL validation", () => {
  test.each(["https://example.org/paper.pdf", "http://arxiv.org/abs/1234.5678"])("accepts %s", (url) => {
    expect(isSafeExternalUrl(url)).toBe(true);
  });
  test.each([
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "ftp://example.org/x",
    "//example.org",
    "example.org",
    "",
    `https://example.org/${"a".repeat(5000)}`,
  ])("rejects %s", (url) => {
    expect(normalizeExternalUrl(url)).toBeNull();
  });
});

describe("post-login redirect targets", () => {
  test("keeps same-origin paths", () => {
    expect(safeRedirectPath("/q/12/some-question?tab=1")).toBe("/q/12/some-question?tab=1");
  });
  test.each(["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/ok\nSet-Cookie: x", null, undefined, ""])(
    "falls back for %j",
    (input) => {
      expect(safeRedirectPath(input, "/home")).toBe("/home");
    },
  );
});

describe("text helpers", () => {
  test("slugify produces url-safe slugs", () => {
    expect(slugify("Can the D'Agapeyeff cipher be solved?")).toBe("can-the-dagapeyeff-cipher-be-solved");
    expect(slugify("Été à Zürich — 3×3!")).toMatch(/^[a-z0-9-]+$/);
    expect(slugify("x".repeat(300)).length).toBeLessThanOrEqual(72);
  });
  test("truncate respects the limit", () => {
    const out = truncate("one two three four five six seven eight nine ten", 20);
    expect(out.length).toBeLessThanOrEqual(20);
    expect(out.endsWith("…")).toBe(true);
    expect(truncate("short", 20)).toBe("short");
  });
  test("tidyMultiline normalises newlines", () => {
    expect(tidyMultiline("a\r\n\r\n\r\n\r\nb  \n")).toBe("a\n\nb");
  });
  test("trigram similarity ranks near-duplicates above unrelated text", () => {
    const near = trigramSimilarity("Is the Collatz conjecture true?", "Is the Collatz conjecture true for all integers?");
    const far = trigramSimilarity("Is the Collatz conjecture true?", "Which TESS candidates are real planets?");
    expect(near).toBeGreaterThan(0.5);
    expect(far).toBeLessThan(0.2);
  });
  test("content hash ignores case, spacing and punctuation", () => {
    expect(contentHash("Hello,  World!")).toBe(contentHash("hello world"));
    expect(contentHash("a", "b")).not.toBe(contentHash("ab"));
  });
  test("stable hash ignores key order", () => {
    expect(stableHash({ a: 1, b: [1, { c: 2, d: 3 }] })).toBe(stableHash({ b: [1, { d: 3, c: 2 }], a: 1 }));
    expect(stableHash({ a: 1 })).not.toBe(stableHash({ a: 2 }));
  });
  test("safeEqual compares without early exit on length", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("usernames and params", () => {
  test("username rules", () => {
    expect(isValidUsername("ada_lovelace")).toBe(true);
    expect(isValidUsername("ab")).toBe(false);
    expect(isValidUsername("Has Space")).toBe(false);
    expect(isValidUsername("../etc")).toBe(false);
    expect(isReservedUsername("admin")).toBe(true);
    expect(isValidUsername("admin")).toBe(false);
  });
  test("query helpers", () => {
    expect(positiveInt("12")).toBe(12);
    expect(positiveInt("-1")).toBeNull();
    expect(positiveInt("1e9x")).toBeNull();
    expect(positiveInt("99", 50)).toBeNull();
    expect(withQuery("/search", { q: "a b", p: null })).toBe("/search?q=a+b");
    expect(isUuid("3f2c1a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b")).toBe(true);
    expect(isUuid("1 OR 1=1")).toBe(false);
  });
});
