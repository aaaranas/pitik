import { cn } from "@/lib/utils";

/**
 * The Pitik mark: a shutter in its ring, with a viewfinder tick at ten o'clock.
 *
 * The geometry is the same drawing as the app icon — `scripts/generate-icons.mjs`
 * works in fractions of the icon's edge, and these numbers are those fractions
 * on a 32-unit viewBox (ring 0.345/0.265, shutter 0.2, tick 0.435 at 135°).
 * If one moves, move the other: the installed icon and the in-app mark being
 * visibly different marks is worse than either being imperfect.
 *
 * One colour, inherited, so it works in blue on white and white on blue.
 */
export function PitikMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      {/* Stroked at the ring's mid-radius, so the painted band spans
          0.265–0.345 of the edge exactly as the icon's annulus does. */}
      <circle cx="16" cy="16" r="9.76" fill="none" stroke="currentColor" strokeWidth="2.56" />
      <circle cx="16" cy="16" r="6.4" fill="currentColor" />
      <circle cx="6.16" cy="6.16" r="1.6" fill="currentColor" />
    </svg>
  );
}
