import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { enabledSocialProviders } from "@/auth/auth";
import { getViewer } from "@/auth/session";
import { AuthForm } from "@/components/auth/auth-form";
import { firstParam } from "@/lib/params";
import { safeRedirectPath } from "@/lib/urls";

export const metadata: Metadata = { title: "Create an account", robots: { index: false } };

const INTENT_NOTICES: Record<string, string> = {
  vote: "Sign in to upvote. Your vote will be counted as soon as you are in.",
  follow: "Sign in to follow this question. You will be following it as soon as you are in.",
};

async function Content({ searchParams }: PageProps<"/sign-up">) {
  const [query, viewer] = await Promise.all([searchParams, getViewer()]);
  const next = safeRedirectPath(firstParam(query.next), "/");
  if (viewer) redirect(next);
  const intent = firstParam(query.intent) ?? "";
  const notice =
    firstParam(query.error) === "oauth"
      ? "That sign-in did not complete. Please try again."
      : (INTENT_NOTICES[intent.split(":")[0] ?? ""] ?? (next !== "/" ? "Sign in to continue where you left off." : null));
  return <AuthForm mode="sign-up" next={next} intent={intent} providers={enabledSocialProviders()} notice={notice} />;
}

export default function Page(props: PageProps<"/sign-up">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-sm" aria-busy="true" />}>
      <Content {...props} />
    </Suspense>
  );
}
