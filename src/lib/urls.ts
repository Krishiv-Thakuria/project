/**
 * URL safety helpers. External links are only ever http(s), carry no embedded
 * credentials, and are normalised before storage so duplicates collapse.
 */

const MAX_URL_LENGTH = 2000;

export function normalizeExternalUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
  url.hash = "";
  return url.toString();
}

export function isSafeExternalUrl(input: string): boolean {
  return normalizeExternalUrl(input) !== null;
}

/** Display form of a link: host without "www." plus a shortened path. */
export function displayHost(input: string): string {
  try {
    return new URL(input).hostname.replace(/^www\./, "");
  } catch {
    return input;
  }
}

/**
 * Accept only same-origin relative paths for post-login redirects, so a
 * crafted `next` parameter cannot send people to another site.
 */
export function safeRedirectPath(input: string | null | undefined, fallback = "/"): string {
  if (!input) return fallback;
  if (!input.startsWith("/") || input.startsWith("//") || input.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(input)) return fallback;
  try {
    const parsed = new URL(input, "http://local.invalid");
    if (parsed.origin !== "http://local.invalid") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
