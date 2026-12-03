"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { moderateCampaignAction, resolveReportAction, setRoleAction } from "@/app/actions/moderation";
import { FormMessage } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action";

function useModAction() {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const run = (action: () => Promise<ActionResult<unknown>>, done: string, after?: () => void) =>
    startTransition(async () => {
      setMessage(null);
      const result = await action();
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      toast(done);
      after?.();
      router.refresh();
    });
  return { pending, message, run };
}

/** Every moderation decision needs a written reason; it goes into the audit log. */
function ReasonInput({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  return (
    <>
      <label htmlFor={id} className="sr-only">
        Reason (recorded in the audit log)
      </label>
      <input id={id} className="input" placeholder="Reason (recorded in the audit log)" maxLength={500} value={value} onChange={(event) => onChange(event.target.value)} />
    </>
  );
}

export function ReportControls({ reportId }: { reportId: string }) {
  const { pending, message, run } = useModAction();
  const [reason, setReason] = useState("");
  return (
    <div className="mt-2 space-y-2">
      <ReasonInput id={`report-${reportId}`} value={reason} onChange={setReason} />
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={() => run(() => resolveReportAction(reportId, "actioned", reason), "Report marked as actioned.")}>
          Mark actioned
        </button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={pending} onClick={() => run(() => resolveReportAction(reportId, "dismissed", reason), "Report dismissed.")}>
          Dismiss
        </button>
      </div>
      {message ? <FormMessage>{message}</FormMessage> : null}
    </div>
  );
}

const MOVES: Record<string, { move: "suspend" | "restore" | "archive" | "unarchive" | "remove"; label: string; danger?: boolean }[]> = {
  published: [
    { move: "suspend", label: "Suspend" },
    { move: "archive", label: "Archive" },
    { move: "remove", label: "Remove", danger: true },
  ],
  suspended: [
    { move: "restore", label: "Restore" },
    { move: "remove", label: "Remove", danger: true },
  ],
  archived: [
    { move: "unarchive", label: "Reopen" },
    { move: "remove", label: "Remove", danger: true },
  ],
  removed: [{ move: "restore", label: "Restore" }],
};

export function CampaignModerationControls({ campaignId, status }: { campaignId: string; status: string }) {
  const { pending, message, run } = useModAction();
  const [reason, setReason] = useState("");
  const moves = MOVES[status] ?? [];
  if (moves.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="campaign-moderation">
      <ReasonInput id={`campaign-${campaignId}`} value={reason} onChange={setReason} />
      <div className="flex flex-wrap gap-2">
        {moves.map((option) => (
          <button
            key={option.move}
            type="button"
            className={`btn btn-sm ${option.danger ? "btn-danger" : "btn-secondary"}`}
            disabled={pending}
            onClick={() => run(() => moderateCampaignAction(campaignId, option.move, reason), `${option.label}: done.`, () => setReason(""))}
          >
            {option.label}
          </button>
        ))}
      </div>
      {message ? <FormMessage>{message}</FormMessage> : null}
    </div>
  );
}

export function RoleForm() {
  const { pending, message, run } = useModAction();
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<"user" | "moderator" | "admin">("moderator");
  const [reason, setReason] = useState("");
  return (
    <form
      className="grid gap-2 sm:grid-cols-[1fr_160px]"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => setRoleAction(username, role, reason), "Role updated.", () => {
          setUsername("");
          setReason("");
        });
      }}
    >
      <div>
        <label htmlFor="role-username" className="sr-only">
          Username
        </label>
        <input id="role-username" className="input" placeholder="username" autoCapitalize="none" value={username} onChange={(event) => setUsername(event.target.value)} />
      </div>
      <div>
        <label htmlFor="role-role" className="sr-only">
          Role
        </label>
        <select id="role-role" className="input" value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
          <option value="user">User</option>
          <option value="moderator">Moderator</option>
          <option value="admin">Administrator</option>
        </select>
      </div>
      <div className="sm:col-span-2">
        <ReasonInput id="role-reason" value={reason} onChange={setReason} />
      </div>
      <div className="sm:col-span-2">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          Set role
        </button>
      </div>
      {message ? (
        <div className="sm:col-span-2">
          <FormMessage>{message}</FormMessage>
        </div>
      ) : null}
    </form>
  );
}
