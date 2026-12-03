"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { enabledSocialProviders, getAuth } from "@/auth/auth";
import { isReservedUsername, USERNAME_HELP, USERNAME_PATTERN } from "@/auth/usernames";
import { setFollow, setVote } from "@/domain/campaigns/engagement";
import { isDomainError } from "@/lib/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { safeRedirectPath } from "@/lib/urls";

export type AuthFormState = {
  message?: string;
  fieldErrors?: Partial<Record<"name" | "username" | "email" | "identifier" | "password", string>>;
  values?: Partial<Record<"name" | "username" | "email" | "identifier", string>>;
} | null;

const INTENT_PATTERN = /^(vote|follow):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function clientAddress(): Promise<string> {
  const list = await headers();
  return list.get("x-forwarded-for")?.split(",")[0]?.trim() || list.get("x-real-ip") || "unknown";
}

/**
 * Finish what the visitor was doing when they were asked to sign in.
 * Only idempotent, low-stakes actions are replayed; anything else simply
 * returns them to the page they came from.
 */
async function replayIntent(userId: string, intent: string | null): Promise<void> {
  if (!intent || !INTENT_PATTERN.test(intent)) return;
  const [kind, campaignId] = intent.split(":") as ["vote" | "follow", string];
  const actor = { userId, role: "user" as const };
  try {
    if (kind === "vote") await setVote(actor, campaignId, true);
    else await setFollow(actor, campaignId, true);
  } catch (error) {
    if (!isDomainError(error)) throw error;
  }
}

function describeAuthError(error: APIError, fallback: string): string {
  const code = String((error.body as { code?: string } | undefined)?.code ?? "");
  if (code.includes("USERNAME") && code.includes("TAKEN")) return "That username is taken. Try another.";
  if (code.includes("USER_ALREADY_EXISTS")) return "An account with that email already exists. Sign in instead.";
  if (code.includes("PASSWORD_TOO_SHORT")) return "Use a password of at least 8 characters.";
  if (code.includes("PASSWORD_TOO_LONG")) return "That password is too long.";
  if (code.includes("INVALID_EMAIL") && !code.includes("PASSWORD")) return "Enter a valid email address.";
  return fallback;
}

export async function signInAction(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const identifier = String(formData.get("identifier") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeRedirectPath(String(formData.get("next") ?? ""), "/");
  const intent = String(formData.get("intent") ?? "") || null;
  const values = { identifier };

  const fieldErrors: NonNullable<AuthFormState>["fieldErrors"] = {};
  if (!identifier) fieldErrors.identifier = "Enter your email or username.";
  if (!password) fieldErrors.password = "Enter your password.";
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values };

  const limit = await checkRateLimit("signIn", await clientAddress());
  if (!limit.allowed) {
    return { message: "Too many sign-in attempts. Please wait a few minutes and try again.", values };
  }

  let userId: string;
  try {
    const auth = getAuth();
    const requestHeaders = await headers();
    const result = identifier.includes("@")
      ? await auth.api.signInEmail({ body: { email: identifier.toLowerCase(), password }, headers: requestHeaders })
      : await auth.api.signInUsername({ body: { username: identifier.toLowerCase(), password }, headers: requestHeaders });
    if (!result?.user) return { message: "That email or username and password do not match.", values };
    userId = result.user.id;
  } catch (error) {
    if (error instanceof APIError) {
      return { message: "That email or username and password do not match.", values };
    }
    throw error;
  }

  await replayIntent(userId, intent);
  redirect(next);
}

const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter the name you want shown on your profile.").max(60, "Keep your name under 60 characters."),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(USERNAME_PATTERN, USERNAME_HELP)
    .refine((value) => !isReservedUsername(value), "That username is reserved. Choose another."),
  email: z.email("Enter a valid email address.").max(254),
  password: z.string().min(8, "Use at least 8 characters.").max(128, "Use at most 128 characters."),
});

export async function signUpAction(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = {
    name: String(formData.get("name") ?? ""),
    username: String(formData.get("username") ?? ""),
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    password: String(formData.get("password") ?? ""),
  };
  const next = safeRedirectPath(String(formData.get("next") ?? ""), "/");
  const intent = String(formData.get("intent") ?? "") || null;
  const values = { name: raw.name, username: raw.username, email: raw.email };

  const parsed = signUpSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: NonNullable<AuthFormState>["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof typeof fieldErrors;
      fieldErrors[key] ??= issue.message;
    }
    return { fieldErrors, values };
  }

  const limit = await checkRateLimit("signUp", await clientAddress());
  if (!limit.allowed) {
    return { message: "Too many accounts created from this network. Please try again later.", values };
  }

  let userId: string;
  try {
    const result = await getAuth().api.signUpEmail({
      body: {
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        username: parsed.data.username,
      },
      headers: await headers(),
    });
    userId = result.user.id;
  } catch (error) {
    if (error instanceof APIError) {
      return { message: describeAuthError(error, "We could not create that account. Check the details and try again."), values };
    }
    throw error;
  }

  await replayIntent(userId, intent);
  redirect(next);
}

export async function signOutAction(): Promise<void> {
  try {
    await getAuth().api.signOut({ headers: await headers() });
  } catch (error) {
    if (!(error instanceof APIError)) throw error;
  }
  redirect("/");
}

/** Start an OAuth flow. Only providers with configured credentials are accepted. */
export async function socialSignInAction(formData: FormData): Promise<void> {
  const provider = String(formData.get("provider") ?? "");
  const next = safeRedirectPath(String(formData.get("next") ?? ""), "/");
  const enabled = enabledSocialProviders();
  if (!enabled.includes(provider as (typeof enabled)[number])) redirect("/sign-in");

  const result = await getAuth().api.signInSocial({
    body: { provider: provider as "github" | "google", callbackURL: next, errorCallbackURL: "/sign-in?error=oauth" },
    headers: await headers(),
  });
  if (!result?.url) redirect("/sign-in?error=oauth");
  redirect(result.url);
}
