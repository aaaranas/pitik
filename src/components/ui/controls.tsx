"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * One option in a small set: a category, an interval, a caption face.
 *
 * Selected is solid ink. A lit control on a pale body has to read *darker* than
 * its neighbours, and the inverse holds on a dark one — hence `tone`.
 */
export const Choice = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean; tone?: "light" | "dark" }
>(({ selected, tone = "light", className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    aria-pressed={selected}
    className={cn(
      "squish inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-pill px-4 text-sm font-semibold",
      tone === "dark"
        ? selected
          ? "bg-paper-50 text-ink-900"
          : "bg-ink-800 text-paper-50 hover:bg-ink-600"
        : selected
          ? "bg-ink-900 text-paper-50"
          : "bg-paper-200 text-ink-900 hover:bg-paper-300",
      className,
    )}
    {...props}
  />
));
Choice.displayName = "Choice";

/**
 * An on/off row, with the whole row as the target.
 *
 * The knob is positioned from an explicit `left`. Without one its resting place
 * is whatever the button's content alignment gives it, which shipped as a knob
 * sitting outside its own track.
 */
export function SwitchRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = React.useId();
  return (
    <label className="flex cursor-pointer items-center gap-4 px-4 py-3.5">
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-medium text-ink-900">{label}</span>
        <span id={id} className="mt-0.5 block text-sm leading-snug text-ink-600">
          {hint}
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        aria-describedby={id}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-[1.875rem] w-[3.125rem] shrink-0 rounded-pill transition-colors disabled:opacity-40",
          checked ? "bg-brand" : "bg-edge-strong",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute left-[3px] top-[3px] size-6 rounded-pill bg-paper-50 transition-transform",
            checked && "translate-x-5",
          )}
        />
      </button>
    </label>
  );
}
