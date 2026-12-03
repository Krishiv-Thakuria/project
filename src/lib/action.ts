import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getViewer, type Viewer } from "@/auth/session";
import { isModerator } from "@/auth/policies";
import { DomainError, forbidden, unauthenticated, type FieldErrors } from "./errors";
import { enforceRateLimit, type RateLimitName } from "./rate-limit";

/**
 * One wrapper for every server action: resolves the viewer, applies the rate
 * limit, and turns domain errors into a serialisable result instead of an
 * opaque 500. Authorization itself always happens in the domain layer.
 */
export type ActionFailure = {
  ok: false;
  code: string;
  message: string;
  fieldErrors?: FieldErrors;
};
export type ActionResult<T = void> = { ok: true; data: T } | ActionFailure;

type Options = { limit?: RateLimitName };

async function clientAddress(): Promise<string> {
  const list = await headers();
  return list.get("x-forwarded-for")?.split(",")[0]?.trim() || list.get("x-real-ip") || "unknown";
}

export function toFailure(error: unknown): ActionFailure {
  if (error instanceof DomainError) {
    const fieldErrors = error.details?.fieldErrors as FieldErrors | undefined;
    return { ok: false, code: error.code, message: error.message, ...(fieldErrors ? { fieldErrors } : {}) };
  }
  if (error instanceof z.ZodError) {
    const fieldErrors: FieldErrors = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "form";
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return {
      ok: false,
      code: "validation_failed",
      message: error.issues[0]?.message ?? "Some fields need attention.",
      fieldErrors,
    };
  }
  console.error("[action] unexpected error", error);
  return { ok: false, code: "internal", message: "Something went wrong on our side. Please try again." };
}

async function run<T>(
  options: Options,
  resolve: () => Promise<Viewer | null>,
  fn: (viewer: Viewer | null) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const viewer = await resolve();
    if (options.limit) {
      await enforceRateLimit(options.limit, viewer ? `u:${viewer.userId}` : `ip:${await clientAddress()}`);
    }
    return { ok: true, data: await fn(viewer) };
  } catch (error) {
    // Let redirect() and notFound() propagate to Next.
    unstable_rethrow(error);
    return toFailure(error);
  }
}

/** An action that requires a signed-in viewer. */
export function authed<T>(options: Options, fn: (viewer: Viewer) => Promise<T>): Promise<ActionResult<T>> {
  return run(
    options,
    async () => {
      const viewer = await getViewer();
      if (!viewer) throw unauthenticated();
      return viewer;
    },
    (viewer) => fn(viewer!),
  );
}

/** An action for moderators and administrators. */
export function moderated<T>(fn: (viewer: Viewer) => Promise<T>): Promise<ActionResult<T>> {
  return run(
    { limit: "moderation" },
    async () => {
      const viewer = await getViewer();
      if (!viewer) throw unauthenticated();
      if (!isModerator(viewer)) throw forbidden("Only moderators can do that.");
      return viewer;
    },
    (viewer) => fn(viewer!),
  );
}

/** An action available to signed-out visitors too. */
export function open<T>(options: Options, fn: (viewer: Viewer | null) => Promise<T>): Promise<ActionResult<T>> {
  return run(options, getViewer, fn);
}
