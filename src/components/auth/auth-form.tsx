"use client";

import Link from "next/link";
import { useActionState } from "react";
import { type AuthFormState, signInAction, signUpAction, socialSignInAction } from "@/app/actions/auth";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { USERNAME_HELP } from "@/auth/usernames";
import { withQuery } from "@/lib/params";

const PROVIDER_LABELS = { github: "GitHub", google: "Google" } as const;

export function AuthForm({
  mode,
  next,
  intent,
  providers,
  notice,
}: {
  mode: "sign-in" | "sign-up";
  next: string;
  intent: string;
  /** Only providers with configured credentials are passed in. */
  providers: ("github" | "google")[];
  notice?: string | null;
}) {
  const [state, action] = useActionState<AuthFormState, FormData>(mode === "sign-in" ? signInAction : signUpAction, null);
  const other = mode === "sign-in" ? "/sign-up" : "/sign-in";
  const query = { next: next === "/" ? null : next, intent: intent || null };

  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="text-[22px] font-semibold tracking-[-0.01em]">{mode === "sign-in" ? "Sign in" : "Create an account"}</h1>
      <p className="mt-1 text-sm text-muted">
        {mode === "sign-in" ? "New here? " : "Already have an account? "}
        <Link href={withQuery(other, query)} className="link-accent">
          {mode === "sign-in" ? "Create an account" : "Sign in"}
        </Link>
      </p>

      {notice ? (
        <div className="mt-4">
          <FormMessage tone="info">{notice}</FormMessage>
        </div>
      ) : null}

      <form action={action} className="mt-5 space-y-4" noValidate>
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="intent" value={intent} />
        {state?.message ? <FormMessage>{state.message}</FormMessage> : null}
        {mode === "sign-up" ? (
          <>
            <Field label="Name" error={state?.fieldErrors?.name}>
              {(props) => <input {...props} name="name" className="input" autoComplete="name" defaultValue={state?.values?.name} maxLength={60} required />}
            </Field>
            <Field label="Username" hint={USERNAME_HELP} error={state?.fieldErrors?.username}>
              {(props) => (
                <input
                  {...props}
                  name="username"
                  className="input font-mono"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  defaultValue={state?.values?.username}
                  maxLength={24}
                  required
                />
              )}
            </Field>
            <Field label="Email" error={state?.fieldErrors?.email}>
              {(props) => <input {...props} name="email" type="email" className="input" autoComplete="email" defaultValue={state?.values?.email} required />}
            </Field>
          </>
        ) : (
          <Field label="Email or username" error={state?.fieldErrors?.identifier}>
            {(props) => (
              <input
                {...props}
                name="identifier"
                className="input"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                defaultValue={state?.values?.identifier}
                required
              />
            )}
          </Field>
        )}
        <Field label="Password" hint={mode === "sign-up" ? "At least 8 characters." : undefined} error={state?.fieldErrors?.password}>
          {(props) => (
            <input
              {...props}
              name="password"
              type="password"
              className="input"
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              minLength={mode === "sign-up" ? 8 : undefined}
              required
            />
          )}
        </Field>
        <SubmitButton className="btn btn-primary btn-lg w-full" pendingLabel={mode === "sign-in" ? "Signing in…" : "Creating account…"}>
          {mode === "sign-in" ? "Sign in" : "Create account"}
        </SubmitButton>
      </form>

      {providers.length > 0 ? (
        <div className="mt-6 border-t border-line pt-5">
          <p className="eyebrow mb-2">Or continue with</p>
          <div className="flex flex-col gap-2">
            {providers.map((provider) => (
              <form key={provider} action={socialSignInAction}>
                <input type="hidden" name="provider" value={provider} />
                <input type="hidden" name="next" value={next} />
                <button type="submit" className="btn btn-secondary btn-lg w-full">
                  {PROVIDER_LABELS[provider]}
                </button>
              </form>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
