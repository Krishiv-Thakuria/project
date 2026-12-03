"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createContributionAction } from "@/app/actions/contributions";
import { FormMessage } from "@/components/ui/form";
import { Chip } from "@/components/ui/status";
import type { PublicProvider } from "@/integration/providers/registry";
import { formatMinutes } from "@/lib/format";

const DURATIONS = [15, 30, 60, 180];
const PERCENTS = [1, 5, 10];
const ENFORCEABILITY = {
  requested_only: "Requested only: recorded as your preference, cannot be enforced.",
  platform_enforced: "Enforced by the platform.",
  provider_enforced: "Enforced by the provider.",
} as const;

export function ContributeForm({
  campaignId,
  providers,
  defaultPublic,
  connectAvailable,
}: {
  campaignId: string;
  providers: PublicProvider[];
  defaultPublic: boolean;
  /** Whether an agent can actually be connected in this environment. */
  connectAvailable: boolean;
}) {
  const router = useRouter();
  const [providerKey, setProviderKey] = useState(providers[0]?.key ?? "");
  const [limitKind, setLimitKind] = useState<"duration" | "subscription_percent">("duration");
  const [minutes, setMinutes] = useState<number | "custom">(30);
  const [customMinutes, setCustomMinutes] = useState("45");
  const [percent, setPercent] = useState<number | "custom">(5);
  const [customPercent, setCustomPercent] = useState("2");
  const [isPublic, setIsPublic] = useState(defaultPublic);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const provider = providers.find((item) => item.key === providerKey) ?? providers[0]!;
  const percentLimit = provider.limits.subscription_percent;
  const durationLimit = provider.limits.duration;
  const activeLimit = limitKind === "duration" ? durationLimit : percentLimit;
  const chosenMinutes = minutes === "custom" ? Number(customMinutes) : minutes;
  const chosenPercent = percent === "custom" ? Number(customPercent) : percent;

  function chooseProvider(key: string) {
    setProviderKey(key);
    const next = providers.find((item) => item.key === key);
    if (next && !next.limits.subscription_percent.available) setLimitKind("duration");
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createContributionAction(campaignId, {
        provider: provider.key,
        limitKind,
        minutes: limitKind === "duration" ? chosenMinutes : undefined,
        percent: limitKind === "subscription_percent" ? chosenPercent : undefined,
        isPublic,
      });
      if (!result.ok) {
        const first = result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] : null;
        setError(first ?? result.message);
        return;
      }
      router.push(`/contributions/${result.data.id}`);
    });
  }

  const option = (active: boolean, disabled = false) =>
    `rounded-[5px] border px-3 py-2 text-left text-[13.5px] transition-colors ${
      disabled
        ? "cursor-not-allowed border-line bg-sunken/50 text-muted"
        : active
          ? "border-accent bg-accent-wash text-ink"
          : "border-line-strong bg-raised text-ink hover:border-muted"
    }`;

  return (
    <form onSubmit={submit} className="space-y-7" data-testid="contribute-form">
      <fieldset>
        <legend className="label">1. Choose your agent</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Agent">
          {providers.map((item) => (
            <button
              key={item.key}
              type="button"
              role="radio"
              aria-checked={item.key === provider.key}
              data-testid={`provider-${item.key}`}
              onClick={() => chooseProvider(item.key)}
              className={option(item.key === provider.key)}
            >
              <span className="block font-medium">{item.displayName}</span>
              <span className="block text-[12.5px] text-ink-soft">by {item.vendor}</span>
            </button>
          ))}
        </div>
        {provider.availability === "not_yet_connectable" ? (
          <p className="hint mt-2">
            {connectAvailable
              ? `A one-click ${provider.displayName} connector is not available yet. In this development environment you can connect an agent manually with a connection token.`
              : `The ${provider.displayName} connector is not available yet. Your contribution will be saved as pending and nothing will run until a connector exists.`}
          </p>
        ) : null}
      </fieldset>

      <fieldset>
        <legend className="label">2. Set a limit</legend>
        <div className="mt-2 flex gap-1.5" role="radiogroup" aria-label="Limit type">
          <button type="button" role="radio" aria-checked={limitKind === "duration"} onClick={() => setLimitKind("duration")} className={option(limitKind === "duration")}>
            Research time
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={limitKind === "subscription_percent"}
            aria-disabled={!percentLimit.available}
            disabled={!percentLimit.available}
            data-testid="limit-percent"
            onClick={() => setLimitKind("subscription_percent")}
            className={option(limitKind === "subscription_percent", !percentLimit.available)}
          >
            Share of subscription {percentLimit.available ? null : <Chip className="ml-1.5">Unavailable</Chip>}
          </button>
        </div>

        {limitKind === "duration" ? (
          <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Research time">
            {DURATIONS.map((value) => (
              <button key={value} type="button" role="radio" aria-checked={minutes === value} onClick={() => setMinutes(value)} className={option(minutes === value)}>
                {formatMinutes(value)}
              </button>
            ))}
            <button type="button" role="radio" aria-checked={minutes === "custom"} onClick={() => setMinutes("custom")} className={option(minutes === "custom")}>
              Custom
            </button>
            {minutes === "custom" ? (
              <label className="flex items-center gap-2 text-[13px] text-ink-soft">
                <input
                  type="number"
                  min={5}
                  max={1440}
                  step={1}
                  value={customMinutes}
                  onChange={(event) => setCustomMinutes(event.target.value)}
                  className="input w-24"
                  aria-label="Custom research time in minutes"
                />
                minutes
              </label>
            ) : null}
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Share of subscription">
            {PERCENTS.map((value) => (
              <button key={value} type="button" role="radio" aria-checked={percent === value} onClick={() => setPercent(value)} className={option(percent === value)}>
                {value}%
              </button>
            ))}
            <button type="button" role="radio" aria-checked={percent === "custom"} onClick={() => setPercent("custom")} className={option(percent === "custom")}>
              Custom
            </button>
            {percent === "custom" ? (
              <label className="flex items-center gap-2 text-[13px] text-ink-soft">
                <input type="number" min={0.1} max={100} step={0.1} value={customPercent} onChange={(event) => setCustomPercent(event.target.value)} className="input w-24" aria-label="Custom percentage" />%
              </label>
            ) : null}
          </div>
        )}

        <div className="well mt-3 px-3 py-2.5 text-[13px] leading-snug text-ink-soft" data-testid="limit-explanation">
          <p>
            <span className="font-medium text-ink">{ENFORCEABILITY[activeLimit.enforceability]}</span> {activeLimit.explanation}
          </p>
          {!percentLimit.available ? (
            <p className="mt-1.5" data-testid="percent-unavailable">
              <span className="font-medium text-ink">Percentage limits are unavailable.</span> {percentLimit.explanation}
            </p>
          ) : null}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">3. Choose what is public</legend>
        <label className="mt-2 flex items-start gap-2.5 text-[13.5px] leading-snug">
          <input type="checkbox" checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} className="mt-0.5 size-4 accent-[var(--accent)]" />
          <span>
            Show my name on this question&rsquo;s contributor list and activity.
            <span className="hint block">If unchecked, your agent&rsquo;s work is still published, credited to an anonymous contributor.</span>
          </span>
        </label>
      </fieldset>

      {error ? <FormMessage>{error}</FormMessage> : null}

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <button type="submit" className="btn btn-primary btn-lg" disabled={pending} data-testid="contribute-submit">
          {pending ? "Saving…" : "Save contribution"}
        </button>
        <p className="hint max-w-sm">Nothing starts running when you save. Research begins only when an agent connects.</p>
      </div>
    </form>
  );
}
