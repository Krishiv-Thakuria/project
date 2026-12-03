import { cache } from "react";
import { io } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { UserRole } from "@/db/schema";
import { getAuth } from "./auth";
import type { Actor } from "./policies";

/**
 * The signed-in person, as seen by server components and server actions.
 * It is an `Actor`, so it can be handed straight to domain functions.
 */
export type Viewer = Actor & {
  name: string;
  username: string | null;
  email: string;
  image: string | null;
  isDemo: boolean;
};

/**
 * Resolve the current session. Deduplicated per request; the role is read
 * from the database on every request, so a role change applies immediately.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  // Everything that depends on who is asking is request-time work. Awaiting
  // io() keeps it (and any clock reads that follow) out of prerenders.
  await io();
  const result = await getAuth().api.getSession({ headers: await headers() });
  if (!result) return null;
  const user = result.user as typeof result.user & {
    role?: string | null;
    isDemo?: boolean | null;
    username?: string | null;
  };
  const role: UserRole = user.role === "admin" || user.role === "moderator" ? user.role : "user";
  return {
    userId: user.id,
    role,
    name: user.name,
    username: user.username ?? null,
    email: user.email,
    image: user.image ?? null,
    isDemo: Boolean(user.isDemo),
  };
});

/** Path of the sign-in page that returns to `nextPath` afterwards. */
export function signInPath(nextPath: string, intent?: string): string {
  const query = new URLSearchParams({ next: nextPath });
  if (intent) query.set("intent", intent);
  return `/sign-in?${query.toString()}`;
}

/** Require a session for a page, sending signed-out visitors to sign in first. */
export async function requireViewer(nextPath: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(signInPath(nextPath));
  return viewer;
}
