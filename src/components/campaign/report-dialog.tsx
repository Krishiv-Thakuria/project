"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { reportAction } from "@/app/actions/engagement";
import { Dialog } from "@/components/ui/dialog";
import { FormMessage } from "@/components/ui/form";
import { FlagIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";

const REASONS = [
  ["spam", "Spam or advertising"],
  ["harmful", "Dangerous or harmful"],
  ["misinformation", "Misleading or fabricated"],
  ["harassment", "Harassment or abuse"],
  ["off_topic", "Not a research question"],
  ["integrity", "Research integrity concern"],
  ["other", "Something else"],
] as const;

export function ReportButton({
  subjectType,
  subjectId,
  signedIn,
  returnTo,
  className = "btn btn-ghost btn-sm",
  label = "Report",
}: {
  subjectType: "campaign" | "finding" | "breakthrough" | "user";
  subjectId: string;
  signedIn: boolean;
  returnTo: string;
  className?: string;
  label?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("spam");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await reportAction({ subjectType, subjectId, reason, details });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOpen(false);
      setDetails("");
      toast(result.data.alreadyReported ? "You have already reported this. Moderators will review it." : "Report sent. Moderators will review it.");
    });
  }

  return (
    <>
      <button
        type="button"
        className={className}
        data-testid="report-button"
        onClick={() => (signedIn ? setOpen(true) : router.push(`/sign-in?next=${encodeURIComponent(returnTo)}`))}
      >
        <FlagIcon size={13} />
        {label}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Report to moderators"
        description="Reports are private. A moderator reviews each one and records the decision."
      >
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label htmlFor="report-reason" className="label mb-1.5">
              Reason
            </label>
            <select id="report-reason" className="input" value={reason} onChange={(event) => setReason(event.target.value)}>
              {REASONS.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="report-details" className="label mb-1.5">
              Details <span className="font-normal text-muted">optional</span>
            </label>
            <textarea
              id="report-details"
              className="input"
              rows={3}
              maxLength={2000}
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              placeholder="What should a moderator know?"
            />
          </div>
          {error ? <FormMessage>{error}</FormMessage> : null}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {pending ? "Sending…" : "Send report"}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
