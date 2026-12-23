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
      "squish inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-slab border-2 px-3 text-sm font-medium",
      tone === "dark"
        ? selected
          ? "border-cream-50 bg-cream-50 text-cocoa-900"
          : "border-cocoa-600 bg-transparent text-cream-50 hover:border-cream-50"
        : selected
          ? "border-cocoa-900 bg-cocoa-900 text-cream-50"
          : "border-cocoa-900 bg-cream-50 text-cocoa-900 hover:bg-cream-200",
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
    <label className="flex cursor-pointer items-center gap-4 px-4 py-3.5 transition-colors hover:bg-cream-100">
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-medium text-cocoa-900">{label}</span>
        <span id={id} className="mt-0.5 block text-sm leading-snug text-cocoa-600">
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
          "relative h-7 w-12 shrink-0 rounded-slab border-2 border-cocoa-900 transition-colors disabled:opacity-40",
          checked ? "bg-sky-base" : "bg-cream-200",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute left-1 top-1 size-4 border-2 border-cocoa-900 transition-transform",
            checked ? "translate-x-5 bg-cocoa-900" : "bg-cream-50",
          )}
        />
      </button>
    </label>
  );
}
