"use server";

import { redirect } from "next/navigation";
import { getAuth } from "@/auth/auth";
import { headers } from "next/headers";
import {
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationPreferenceValues,
  PREFERENCE_KEYS,
  updateNotificationPreferences,
} from "@/domain/notifications/notifications";
import { deleteAccount, setUsername, updateProfile } from "@/domain/profiles/profiles";
import { type ActionResult, authed } from "@/lib/action";
import { validationFailed } from "@/lib/errors";

export async function markNotificationReadAction(notificationId: string): Promise<ActionResult> {
  return authed({ limit: "notifications" }, (viewer) => markNotificationRead(viewer, String(notificationId)));
}

export async function markAllReadAction(): Promise<ActionResult<number>> {
  return authed({ limit: "notifications" }, (viewer) => markAllNotificationsRead(viewer));
}

export async function updateProfileAction(input: unknown): Promise<ActionResult> {
  return authed({ limit: "profileUpdate" }, (viewer) => updateProfile(viewer, input));
}

export async function setUsernameAction(username: string): Promise<ActionResult<string>> {
  return authed({ limit: "profileUpdate" }, (viewer) => setUsername(viewer, String(username)));
}

export async function updatePreferencesAction(values: Record<string, boolean>): Promise<ActionResult> {
  return authed({ limit: "profileUpdate" }, (viewer) => {
    const clean = Object.fromEntries(PREFERENCE_KEYS.map((key) => [key, values[key] === true])) as NotificationPreferenceValues;
    return updateNotificationPreferences(viewer, clean);
  });
}

/** Deleting an account is irreversible, so the person must type their username. */
export async function deleteAccountAction(confirmation: string): Promise<ActionResult> {
  const result = await authed({ limit: "profileUpdate" }, async (viewer) => {
    const expected = viewer.username ?? viewer.email;
    if (String(confirmation).trim().toLowerCase() !== expected.toLowerCase()) {
      throw validationFailed("That does not match.", { confirmation: [`Type ${expected} to confirm.`] });
    }
    await deleteAccount(viewer);
    await getAuth().api.signOut({ headers: await headers() }).catch(() => undefined);
  });
  if (result.ok) redirect("/");
  return result;
}
