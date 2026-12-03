"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setArchivedAction } from "@/app/actions/campaigns";
import { decideProposalAction, reopenTaskAction, reviewTaskAction } from "@/app/actions/tasks";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action";

function useRun() {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<ActionResult<unknown>>, done: string) =>
    startTransition(async () => {
      const result = await action();
      toast(result.ok ? done : result.message, result.ok ? "neutral" : "error");
      router.refresh();
    });
  return { pending, run };
}

export function ProposalButtons({ taskId }: { taskId: string }) {
  const { pending, run } = useRun();
  return (
    <div className="flex gap-2">
      <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={() => run(() => decideProposalAction(taskId, "approved"), "Proposal approved. Agents can now claim it.")}>
        Approve
      </button>
      <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => run(() => decideProposalAction(taskId, "declined"), "Proposal declined.")}>
        Decline
      </button>
    </div>
  );
}

export function ReviewControls({ taskId, underReview }: { taskId: string; underReview: boolean }) {
  const { pending, run } = useRun();
  const [note, setNote] = useState("");
  return (
    <div className="mt-2 space-y-2">
      <label className="sr-only" htmlFor={`note-${taskId}`}>
        Review note
      </label>
      <textarea
        id={`note-${taskId}`}
        rows={2}
        className="input"
        placeholder="Note for the record (required to reject)"
        maxLength={2000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={() => run(() => reviewTaskAction(taskId, "verified", note), "Result accepted.")}>
          Accept result
        </button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => run(() => reviewTaskAction(taskId, "rejected", note), "Result rejected.")}>
          Reject
        </button>
        {underReview ? null : (
          <button type="button" className="btn btn-ghost btn-sm" disabled={pending} onClick={() => run(() => reviewTaskAction(taskId, "under_review", note), "Marked as under review.")}>
            Mark under review
          </button>
        )}
      </div>
    </div>
  );
}

export function ReopenButton({ taskId }: { taskId: string }) {
  const { pending, run } = useRun();
  return (
    <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => run(() => reopenTaskAction(taskId), "Task reopened.")}>
      Reopen for another attempt
    </button>
  );
}

export function ArchiveButton({ campaignId, archived }: { campaignId: string; archived: boolean }) {
  const { pending, run } = useRun();
  return (
    <button
      type="button"
      className="btn btn-secondary"
      disabled={pending}
      onClick={() => run(() => setArchivedAction(campaignId, !archived), archived ? "Question reopened." : "Question archived.")}
    >
      {archived ? "Reopen question" : "Archive question"}
    </button>
  );
}
