"use client";

import { useEffect, useId, useRef } from "react";
import { CloseIcon } from "./icons";

/**
 * Modal dialog built on the native <dialog> element, which provides focus
 * trapping, Escape to close and inert background for free.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  width = "max-w-md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className={`w-[calc(100vw-2rem)] ${width} rounded-lg border border-line-strong bg-raised p-0 text-ink shadow-[0_12px_40px_rgb(32_32_30/0.22)]`}
    >
      {open ? (
        <div className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id={titleId} className="text-base font-semibold leading-snug">
                {title}
              </h2>
              {description ? <p className="hint mt-1">{description}</p> : null}
            </div>
            <button type="button" onClick={onClose} className="btn btn-ghost btn-sm -mr-1.5 -mt-1 px-1.5" aria-label="Close">
              <CloseIcon />
            </button>
          </div>
          <div className="mt-4">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}
