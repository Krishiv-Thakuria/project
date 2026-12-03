"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { decideFindingAction, removeFindingAction } from "@/app/actions/moderation";
import { FormMessage } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import type { FindingStatus, VerificationMethod } from "@/db/schema";
import { FINDING_TRANSITIONS } from "@/domain/memory/finding-state";
import { VERIFICATION_METHOD_LABELS } from "@/domain/verification/policy";

const DECISIONS: { value: string; label: string; target: FindingStatus; from?: FindingStatus[] }[] = [
  { value: "start_review", label: "Start review", target: "under_review" },
  { value: "verify", label: "Mark verified", target: "verified" },
  { value: "dispute", label: "Mark disputed", target: "disputed" },
  { value: "reject", label: "Reject", target: "rejected" },
  { value: "reopen", label: "Reopen for review", target: "under_review", from: ["rejected", "disputed"] },
];

/**
 * Moderator controls for a finding. The server re-checks everything: the
 * verification standard, independence from the author, and the state machine.
 */
export function FindingDecisionForm({
  findingId,
  status,
  acceptedMethods,
  unmet,
}: {
  findingId: string;
  status: FindingStatus;
  acceptedMethods: VerificationMethod[];
  /** Requirements not yet met for verification, for display only. */
  unmet: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const options = DECISIONS.filter(
    (option) =>
      FINDING_TRANSITIONS[status].includes(option.target) &&
      (!option.from || option.from.includes(status)) &&
      !(option.value === "start_review" && (status === "rejected" || status === "disputed")),
  );
  const [chosen, setDecision] = useState(options[0]?.value ?? "");
  // After a decision the finding's status changes and so do the available
  // options; never keep acting on a choice that is no longer offered.
  const decision = options.some((option) => option.value === chosen) ? chosen : (options[0]?.value ?? "");
  const [method, setMethod] = useState<string>(acceptedMethods[0] ?? "expert_review");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await decideFindingAction(findingId, { decision, reason, method: decision === "verify" ? method : undefined });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setReason("");
      toast("Decision recorded.");
      router.refresh();
    });
  }

  function remove() {
    if (reason.trim().length < 10) {
      setError("Give a reason of at least 10 characters before removing a finding.");
      return;
    }
    startTransition(async () => {
      const result = await removeFindingAction(findingId, true, reason);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast("Finding removed from public view.");
      router.refresh();
    });
  }

  if (options.length === 0) return null;

  return (
    <form onSubmit={submit} className="well space-y-3 p-4" data-testid="finding-decision-form">
      <h3 className="eyebrow">Moderator decision</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="decision" className="label mb-1.5">
            Decision
          </label>
          <select id="decision" name="decision" className="input" value={decision} onChange={(event) => setDecision(event.target.value)}>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        {decision === "verify" ? (
          <div>
            <label htmlFor="method" className="label mb-1.5">
              How you checked it
            </label>
            <select id="method" name="method" className="input" value={method} onChange={(event) => setMethod(event.target.value)}>
              {(Object.keys(VERIFICATION_METHOD_LABELS) as VerificationMethod[]).map((value) => (
                <option key={value} value={value}>
                  {VERIFICATION_METHOD_LABELS[value]}
                  {acceptedMethods.includes(value) ? "" : " (not accepted in this field)"}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
      {decision === "verify" && unmet.length > 0 ? (
        <FormMessage tone="info">
          Not yet eligible for verification: {unmet.join(" ")}
        </FormMessage>
      ) : null}
      <div>
        <label htmlFor="decision-reason" className="label mb-1.5">
          Reason <span className="font-normal text-muted">recorded publicly in the finding&rsquo;s history</span>
        </label>
        <textarea
          id="decision-reason"
          name="reason"
          className="input"
          rows={3}
          required
          minLength={20}
          maxLength={4000}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
      {error ? <FormMessage>{error}</FormMessage> : null}
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className="btn btn-danger" onClick={remove} disabled={pending}>
          Remove finding
        </button>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Recording…" : "Record decision"}
        </button>
      </div>
    </form>
  );
}
