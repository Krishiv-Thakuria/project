import { notFound, redirect } from "next/navigation";
import { isModerator } from "@/auth/policies";
import { getViewer, signInPath, type Viewer } from "@/auth/session";

/**
 * Every moderation page calls this first. Non-moderators get a 404 so the
 * area is not advertised; the domain layer re-checks on every read and write.
 */
export async function requireModeratorViewer(path: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(signInPath(path));
  if (!isModerator(viewer)) notFound();
  return viewer;
}
