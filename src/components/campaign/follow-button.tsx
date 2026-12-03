"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { followAction } from "@/app/actions/engagement";
import { useToast } from "@/components/ui/toast";

export function FollowButton({
  campaignId,
  following: initialFollowing,
  count: initialCount,
  signedIn,
  returnTo,
}: {
  campaignId: string;
  following: boolean;
  count: number;
  signedIn: boolean;
  returnTo: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState({ following: initialFollowing, count: initialCount });
  const busy = useRef(false);

  async function toggle() {
    if (!signedIn) {
      router.push(`/sign-in?next=${encodeURIComponent(returnTo)}&intent=${encodeURIComponent(`follow:${campaignId}`)}`);
      return;
    }
    if (busy.current) return;
    busy.current = true;
    const previous = state;
    const next = { following: !previous.following, count: Math.max(0, previous.count + (previous.following ? -1 : 1)) };
    setState(next);
    try {
      const result = await followAction(campaignId, next.following);
      if (result.ok) {
        setState({ following: result.data.following, count: result.data.followerCount });
        toast(result.data.following ? "Following. You will be notified of findings and progress." : "Unfollowed.");
      } else {
        setState(previous);
        toast(result.message, "error");
      }
    } catch {
      setState(previous);
      toast("That could not be saved. Check your connection and try again.", "error");
    } finally {
      busy.current = false;
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={state.following}
      data-testid="follow-button"
      className={`btn ${state.following ? "border-ink/30 bg-sunken text-ink" : "btn-secondary"}`}
    >
      {state.following ? "Following" : "Follow"}
      <span className="font-mono text-[11.5px] tabular-nums text-muted">{state.count}</span>
    </button>
  );
}
