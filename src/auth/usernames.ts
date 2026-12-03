/** Username rules, shared by sign-up validation on the client and the server. */

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_]{2,23}$/;

export const USERNAME_HELP =
  "3 to 24 characters: lowercase letters, numbers and underscores.";

const RESERVED = new Set([
  "admin",
  "administrator",
  "moderator",
  "mod",
  "root",
  "system",
  "support",
  "help",
  "staff",
  "official",
  "unsolved",
  "anonymous",
  "deleted",
  "null",
  "undefined",
  "api",
  "settings",
  "me",
]);

export function isReservedUsername(value: string): boolean {
  return RESERVED.has(value.toLowerCase());
}

export function isValidUsername(value: string): boolean {
  return USERNAME_PATTERN.test(value) && !isReservedUsername(value);
}
