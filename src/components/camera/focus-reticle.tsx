"use client";

/**
 * Tap-to-focus feedback.
 *
 * Drawn wherever the user tapped, whether or not the device honoured the focus
 * request — the reticle acknowledges the *tap*. Whether focus actually moved is
 * reported separately by the camera service; pretending a tap did nothing when
 * the user clearly touched the screen feels broken even when it's honest.
 *
 * It fades by itself: a bracket left over somebody's face is in the way.
 */
export interface FocusPoint {
  x: number;
  y: number;
  id: number;
}

export function FocusReticle({ point }: { point: FocusPoint | null }) {
  if (!point) return null;
  return (
    <div
      key={point.id}
      aria-hidden
      className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
    >
      <svg viewBox="0 0 64 64" fill="none" className="size-16 animate-focus opacity-0">
        {/* Dark under light, so the brackets hold on a white wall too. */}
        {["stroke-black/50 [stroke-width:4]", "stroke-white [stroke-width:2]"].map((stroke) => (
          <path
            key={stroke}
            className={stroke}
            d="M4 18V4h14M46 4h14v14M60 46v14H46M18 60H4V46"
          />
        ))}
      </svg>
    </div>
  );
}
