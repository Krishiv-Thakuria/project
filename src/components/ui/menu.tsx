"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * A small popover menu. Closes on outside click, Escape, and when an item
 * inside it is activated.
 */
export function Menu({
  label,
  trigger,
  triggerClassName = "btn btn-secondary",
  align = "right",
  width = "w-56",
  children,
}: {
  /** Accessible name for the trigger. */
  label: string;
  trigger: React.ReactNode;
  triggerClassName?: string;
  align?: "left" | "right";
  width?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        className={triggerClassName}
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {trigger}
      </button>
      {open ? (
        <div
          id={panelId}
          className={`animate-rise-in absolute top-full z-40 mt-1.5 ${width} ${
            align === "right" ? "right-0" : "left-0"
          } rounded-md border border-line-strong bg-raised p-1 shadow-[0_8px_28px_rgb(32_32_30/0.14)]`}
          onClick={(event) => {
            // Close after choosing an item, but not when interacting with a form control.
            const target = event.target as HTMLElement;
            if (target.closest("a, button[data-menu-close], [role='menuitem']")) setOpen(false);
          }}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

export const menuItemClass =
  "flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left text-[13px] text-ink-soft transition-colors hover:bg-sunken hover:text-ink";

export function MenuSeparator() {
  return <div className="my-1 border-t border-line" role="separator" />;
}
