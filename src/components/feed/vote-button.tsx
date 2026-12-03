"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { voteAction } from "@/app/actions/engagement";
import { UpvoteFilledIcon, UpvoteIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { compactNumber } from "@/lib/format";

/**
 * Upvote control. Updates optimistically and rolls back if the server
 * refuses. The server is the source of truth: one vote per person per
 * question is enforced there, so repeated clicks cannot inflate the count.
 */
export function VoteButton({
  campaignId,
  title,
  voted: initialVoted,
  count: initialCount,
  signedIn,
  returnTo,
  variant = "row",
}: {
  campaignId: string;
  title: string;
  voted: boolean;
  count: number;
  signedIn: boolean;
  /** Where to come back to after signing in. */
  returnTo: string;
  variant?: "row" | "page";
}) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState({ voted: initialVoted, count: initialCount });
  const busy = useRef(false);

  async function toggle() {
    if (!signedIn) {
      router.push(`/sign-in?next=${encodeURIComponent(returnTo)}&intent=${encodeURIComponent(`vote:${campaignId}`)}`);
      return;
    }
    if (busy.current) return;
    busy.current = true;
    const previous = state;
    const next = { voted: !previous.voted, count: Math.max(0, previous.count + (previous.voted ? -1 : 1)) };
    setState(next);
    try {
      const result = await voteAction(campaignId, next.voted);
      if (result.ok) {
        setState({ voted: result.data.voted, count: result.data.upvoteCount });
      } else {
        setState(previous);
        toast(result.code === "unauthenticated" ? "Sign in to upvote questions." : result.message, "error");
      }
    } catch {
      setState(previous);
      toast("Your vote could not be saved. Check your connection and try again.", "error");
    } finally {
      busy.current = false;
    }
  }

  // The accessible name starts with the visible text (the count), as WCAG 2.5.3 asks.
  const shown = state.count.toLocaleString("en-US");
  const label = state.voted
    ? `${shown} upvotes. Upvoted. Remove your upvote from: ${title}`
    : `${shown} upvotes. Upvote: ${title}`;
  const Icon = state.voted ? UpvoteFilledIcon : UpvoteIcon;

  if (variant === "page") {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={state.voted}
        aria-label={label}
        data-testid="vote-button"
        className={`btn ${state.voted ? "border-accent/40 bg-accent-wash text-accent-strong hover:border-accent" : "btn-secondary"}`}
      >
        <Icon size={15} />
        <span className="font-mono tabular-nums" data-testid="vote-count">
          {state.count.toLocaleString("en-US")}
        </span>
        <span className="hidden sm:inline">{state.voted ? "Upvoted" : "Upvote"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={state.voted}
      aria-label={label}
      data-testid="vote-button"
      className={`group flex h-11 w-10 shrink-0 flex-col items-center justify-center rounded-[5px] border transition-colors ${
        state.voted
          ? "border-accent/35 bg-accent-wash text-accent-strong"
          : "border-transparent text-muted hover:border-line-strong hover:bg-raised hover:text-accent"
      }`}
    >
      <Icon size={15} />
      <span className="font-mono text-[11.5px] font-medium leading-4 tabular-nums" data-testid="vote-count">
        {compactNumber(state.count)}
      </span>
    </button>
  );
}
