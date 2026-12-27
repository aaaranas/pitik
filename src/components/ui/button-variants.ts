import { cva } from "class-variance-authority";

/**
 * Buttons.
 *
 * Kept apart from `button.tsx` so a server component can style a link with it:
 * a function exported from a "use client" module cannot be called on the server.
 *
 * Sized around thumbs first: `md`, `lg`, and `icon` clear the 44px touch
 * target, for anything that can end up tapped one-handed on a camera screen
 * in the dark. `sm` (h-9) and `icon-sm` (size-9) are 36px on purpose — they
 * are for dense, secondary rows, not a screen's primary action.
 */
export const buttonVariants = cva(
  "squish inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-pill font-semibold tracking-[-0.01em] disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        // White on the brand blue is 6.9:1, and the loudest thing on the screen.
        primary: "bg-brand text-paper-50 hover:bg-brand-press",
        // Starts a shoot. Ink on tomato: white would be under 3:1.
        shutter: "bg-tomato text-ink-900 hover:bg-tomato-press",
        // Reads as white on a dark ground, where the blue would sink.
        soft: "bg-paper-200 text-ink-900 hover:bg-paper-300",
        outline: "border-[1.5px] border-edge-strong bg-paper-50 text-ink-900 hover:border-ink-900",
        ghost: "text-ink-600 hover:bg-paper-200 hover:text-ink-900",
        danger: "bg-alert-tint text-alert hover:bg-alert hover:text-paper-50",
      },
      size: {
        sm: "h-9 px-3.5 text-[0.8125rem]",
        md: "h-11 px-5 text-sm",
        lg: "h-14 px-7 text-base",
        icon: "size-11",
        "icon-sm": "size-9",
      },
    },
    defaultVariants: { variant: "soft", size: "md" },
  },
);
