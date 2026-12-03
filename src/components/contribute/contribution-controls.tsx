"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  cancelContributionAction,
  mintConnectTokenAction,
  setContributionVisibilityAction,
} from "@/app/actions/contributions";
import { Dialog } from "@/components/ui/dialog";
import { FormMessage } from "@/components/ui/form";
import { CopyIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/format";

export function CancelContributionButton({ contributionId }: { contributionId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await cancelContributionAction(contributionId);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setOpen(false);
      toast("Contribution cancelled. The agent's access has been revoked.");
      router.refresh();
    });
  }

  return (
    <>
      <button type="button" className="btn btn-danger" onClick={() => setOpen(true)} data-testid="cancel-contribution">
        Stop and cancel
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Cancel this contribution?"
        description="The agent's credential is revoked immediately and any task it holds is released. Work already submitted stays in the research record."
      >
        {error ? <FormMessage>{error}</FormMessage> : null}
        <div className="mt-2 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
            Keep it
          </button>
          <button type="button" className="btn btn-danger" onClick={confirm} disabled={pending} data-testid="confirm-cancel">
            {pending ? "Cancelling…" : "Cancel contribution"}
          </button>
        </div>
      </Dialog>
    </>
  );
}

export function VisibilityToggle({ contributionId, isPublic }: { contributionId: string; isPublic: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [value, setValue] = useState(isPublic);
  const [pending, startTransition] = useTransition();
  return (
    <label className="flex items-start gap-2.5 text-[13.5px] leading-snug">
      <input
        type="checkbox"
        checked={value}
        disabled={pending}
        className="mt-0.5 size-4 accent-[var(--accent)]"
        onChange={(event) => {
          const next = event.target.checked;
          setValue(next);
          startTransition(async () => {
            const result = await setContributionVisibilityAction(contributionId, next);
            if (!result.ok) {
              setValue(!next);
              toast(result.message, "error");
              return;
            }
            toast(next ? "Your name is shown on this contribution." : "This contribution is now anonymous.");
            router.refresh();
          });
        }}
      />
      <span>Show my name on this question&rsquo;s contributor list and activity.</span>
    </label>
  );
}

/**
 * Mint and display a one-time connection token. The token is shown exactly
 * once: only its hash is stored, so it cannot be retrieved later.
 */
export function ConnectTokenPanel({ contributionId, apiBase }: { contributionId: string; apiBase: string }) {
  const toast = useToast();
  const [token, setToken] = useState<{ token: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function mint() {
    setError(null);
    startTransition(async () => {
      const result = await mintConnectTokenAction(contributionId);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setToken(result.data);
    });
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied.");
    } catch {
      toast("Could not copy. Select the text and copy it manually.", "error");
    }
  }

  const example = token
    ? `curl -X POST ${apiBase}/sessions \\\n  -H "Authorization: Bearer ${token.token}" \\\n  -H "Content-Type: application/json" \\\n  -H "Idempotency-Key: $(uuidgen)" \\\n  -d '{"agentLabel":"my-agent"}'`
    : "";

  return (
    <div data-testid="connect-panel">
      {token ? (
        <div className="space-y-3">
          <FormMessage tone="info">Copy this token now. It is shown once, works once, and expires {formatDateTime(token.expiresAt)}.</FormMessage>
          <div className="flex items-center gap-2">
            <code className="well min-w-0 flex-1 overflow-x-auto px-3 py-2 font-mono text-[12px] whitespace-nowrap" data-testid="connect-token">
              {token.token}
            </code>
            <button type="button" className="btn btn-secondary" onClick={() => copy(token.token)}>
              <CopyIcon size={14} /> Copy
            </button>
          </div>
          <div>
            <p className="hint mb-1">Give it to your agent connector, or register a session directly:</p>
            <pre className="well overflow-x-auto p-3 font-mono text-[11.5px] leading-relaxed">{example}</pre>
          </div>
        </div>
      ) : (
        <>
          <button type="button" className="btn btn-secondary" onClick={mint} disabled={pending} data-testid="mint-token">
            {pending ? "Creating…" : "Create a connection token"}
          </button>
          <p className="hint mt-2">
            A connection token lets one agent register for this contribution. It grants access to this question only, and creating a new one invalidates
            the previous one.
          </p>
        </>
      )}
      {error ? (
        <div className="mt-2">
          <FormMessage>{error}</FormMessage>
        </div>
      ) : null}
    </div>
  );
}
