"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteDraftAction } from "@/app/actions/campaigns";
import { useToast } from "@/components/ui/toast";

export function DeleteDraftButton({ draftId }: { draftId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await deleteDraftAction(draftId);
          toast(result.ok ? "Draft deleted." : result.message, result.ok ? "neutral" : "error");
          router.refresh();
        })
      }
    >
      Delete
    </button>
  );
}
