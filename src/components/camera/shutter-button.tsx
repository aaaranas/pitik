"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * The shutter.
 *
 * The one control that must never feel like a web page. It is deliberately
 * oversized, sits in the thumb arc, and responds on `pointerdown` rather than
 * `click` so the ring collapses at the instant of the press — the ~80ms a click
 * event waits is exactly the gap that makes a camera feel laggy.
 */
export interface ShutterButtonProps {
  onCapture: () => void;
  disabled?: boolean;
  /** Renders the countdown numeral in place of the shutter. */
  countdown?: number | null;
  busy?: boolean;
  label?: string;
}

export function ShutterButton({
  onCapture,
  disabled,
  countdown,
  busy,
  label = "Take a photo",
}: ShutterButtonProps) {
  /** A pointer press has already fired; its trailing `click` must not. */
  const firedByPointer = useRef(false);
  const counting = typeof countdown === "number" && countdown > 0;

  return (
    <button
      type="button"
      aria-label={counting ? `Capturing in ${countdown}` : label}
      disabled={disabled || counting}
      onPointerDown={(event) => {
        // Primary pointer only: a stray palm contact shouldn't fire a frame.
        // Primary button only, so opening a context menu doesn't either.
        if (!event.isPrimary || event.button !== 0 || disabled || counting) return;
        firedByPointer.current = true;
        onCapture();
      }}
      onClick={(event) => {
        // A keyboard, a switch or a screen reader sends a `click` with no
        // pointer behind it (`detail` is 0). Listening to the pointer alone
        // meant those presses silently did nothing.
        const handled = firedByPointer.current && event.detail !== 0;
        firedByPointer.current = false;
        if (!handled) onCapture();
      }}
      className={cn(
        "group relative grid size-[4.75rem] shrink-0 place-items-center rounded-full",
        "outline-offset-4 disabled:opacity-60",
      )}
    >
      {/* Outer ring — the fixed body of the button. */}
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 rounded-full border-[3px] transition-colors duration-200",
          counting ? "border-blush-deep" : "border-cocoa-900",
        )}
      />
      {/* Inner disc — collapses under the thumb. */}
      <span
        aria-hidden
        className={cn(
          "size-[3.75rem] rounded-full bg-cream-50 border-2 border-cocoa-900 transition-transform duration-100 ease-out",
          "group-active:scale-[0.86]",
          busy && "animate-pulse",
          counting && "bg-blush-deep",
        )}
      />
      {counting ? (
        <span className="absolute font-display text-3xl font-extrabold text-cream-50 tabular-nums">
          {countdown}
        </span>
      ) : null}
    </button>
  );
}

/**
 * The white blink after a capture.
 *
 * Keyed by capture count so React remounts it — restarting a CSS animation by
 * toggling a class requires a reflow hack that is easy to get subtly wrong.
 *
 * `opacity-0` is the base state and is load-bearing. A CSS animation only
 * controls the property while it is running; the moment it ends the element
 * falls back to its own styles. Without this the flash would finish and then
 * snap to a fully opaque white sheet, blanking the viewfinder until the next
 * shutter press restarted the animation.
 */
export function ShutterFlash({ flashKey }: { flashKey: number }) {
  if (!flashKey) return null;
  return (
    <div
      key={flashKey}
      aria-hidden
      className="animate-shutter-flash pointer-events-none absolute inset-0 z-30 bg-white opacity-0"
    />
  );
}
