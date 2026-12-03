"use client";

import { useId } from "react";
import { useFormStatus } from "react-dom";

/** A labelled form control with hint and error text wired up for assistive technology. */
export function Field({
  label,
  hint,
  error,
  optional = false,
  counter,
  children,
  className = "",
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string | null;
  optional?: boolean;
  /** e.g. "42 / 160" */
  counter?: string;
  /** Render prop receiving the ids to attach to the control. */
  children: (props: { id: string; "aria-describedby": string | undefined; "aria-invalid": boolean | undefined }) => React.ReactNode;
  className?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="label">
          {label}
          {optional ? <span className="ml-1.5 font-normal text-muted">optional</span> : null}
        </label>
        {counter ? <span className="meta shrink-0">{counter}</span> : null}
      </div>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {error ? (
        <p id={errorId} className="mt-1.5 text-[12.5px] leading-5 text-bad" role="alert">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="hint mt-1.5">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Submit button for forms using a server action; shows a pending state. */
export function SubmitButton({
  children,
  pendingLabel,
  className = "btn btn-primary",
  disabled = false,
  ...props
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type"> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || disabled} aria-busy={pending} {...props}>
      {pending ? (pendingLabel ?? "Working…") : children}
    </button>
  );
}

export function FormMessage({ tone = "error", children }: { tone?: "error" | "success" | "info"; children: React.ReactNode }) {
  if (!children) return null;
  const tones = {
    error: "border-bad/30 bg-bad-wash text-bad",
    success: "border-good/30 bg-good-wash text-good",
    info: "border-note/30 bg-note-wash text-note",
  } as const;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-[5px] border px-3 py-2 text-[13px] leading-5 ${tones[tone]}`}>
      {children}
    </div>
  );
}
