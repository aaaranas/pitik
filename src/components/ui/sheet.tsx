"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Bottom sheet (centred from `sm` up) and confirmation dialog, both on Radix.
 *
 * Radix is here for exactly one reason: focus trapping, scroll locking, and
 * `aria-modal` wiring that actually works with VoiceOver and TalkBack. The
 * visual layer is entirely ours — nothing about this should read as a stock
 * component library.
 */

export const SheetRoot = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;
export const SheetClose = Dialog.Close;

function Overlay({ className }: { className?: string }) {
  return (
    <Dialog.Overlay
      className={cn(
        "fixed inset-0 z-50 bg-cocoa-900/60 data-[state=open]:animate-fade",
        className,
      )}
    />
  );
}

export interface SheetContentProps extends React.ComponentPropsWithoutRef<typeof Dialog.Content> {
  title: string;
  description?: string;
  /** Hides the visible heading but keeps it for screen readers. */
  hideTitle?: boolean;
  footer?: React.ReactNode;
}

/** Slides up from the bottom edge. The default on phones. */
export const Sheet = React.forwardRef<HTMLDivElement, SheetContentProps>(
  ({ className, title, description, hideTitle, footer, children, ...props }, ref) => (
    <Dialog.Portal>
      <Overlay />
      <Dialog.Content
        ref={ref}
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88svh] w-full max-w-lg flex-col rounded-t-slab border-2 border-b-0 border-cocoa-900 bg-cream-50 shadow-[0_-6px_0_var(--color-sky-base)]",
          "sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-slab sm:border-b-2 sm:shadow-[6px_6px_0_var(--color-sky-base)]",
          "data-[state=open]:animate-sheet sm:data-[state=open]:animate-fade",
          className,
        )}
        style={{ paddingBottom: "var(--safe-bottom)" }}
        {...props}
      >
        <header className="flex items-start justify-between gap-4 px-5 pb-3 pt-5">
          <div className={cn(hideTitle && "sr-only")}>
            <Dialog.Title className="font-display font-extrabold tracking-[-0.02em] text-2xl leading-tight text-cocoa-900">
              {title}
            </Dialog.Title>
            {description ? (
              <Dialog.Description className="mt-1 text-sm text-cocoa-600">
                {description}
              </Dialog.Description>
            ) : null}
          </div>
          {!hideTitle ? (
            <Dialog.Close
              className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-slab text-cocoa-600 transition hover:bg-cream-200 hover:text-cocoa-900"
              aria-label="Close"
            >
              <X className="size-5" />
            </Dialog.Close>
          ) : null}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
          {children}
        </div>

        {footer ? <div className="border-t-2 border-cocoa-900 px-5 pb-5 pt-4">{footer}</div> : null}
      </Dialog.Content>
    </Dialog.Portal>
  ),
);
Sheet.displayName = "Sheet";

/** Centred modal, used for destructive confirmations. */
export const Modal = React.forwardRef<HTMLDivElement, SheetContentProps>(
  ({ className, title, description, footer, children, ...props }, ref) => (
    <Dialog.Portal>
      <Overlay />
      <Dialog.Content
        ref={ref}
        className={cn(
          "fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-slab border-2 border-cocoa-900 bg-cream-50 p-5 shadow-[6px_6px_0_var(--color-blush-base)] data-[state=open]:animate-fade",
          className,
        )}
        {...props}
      >
        <Dialog.Title className="font-display font-extrabold tracking-[-0.02em] text-xl text-cocoa-900">{title}</Dialog.Title>
        {description ? (
          <Dialog.Description className="mt-2 text-sm leading-relaxed text-cocoa-600">
            {description}
          </Dialog.Description>
        ) : null}
        {children ? <div className="mt-4">{children}</div> : null}
        {footer ? <div className="mt-5 flex gap-2">{footer}</div> : null}
      </Dialog.Content>
    </Dialog.Portal>
  ),
);
Modal.displayName = "Modal";
