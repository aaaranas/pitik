import { cn } from "@/lib/utils";

/**
 * The Pitik mark: four tiles off the poster, with the shutter in the last.
 *
 * The same drawing as the app icon. `scripts/generate-icons.mjs` paints it from
 * the same description: quarters of the edge, a corner, a square, an arch, and
 * a disc of radius 0.17. If one moves, move the other: the installed icon and
 * the in-app mark being visibly different is worse than either being imperfect.
 */
export function PitikMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8", className)}>
      <path d="M0 0h16v16H0z" className="fill-brand" />
      <path d="M0 0a16 16 0 0 1 16 16H0z" className="fill-pink" />
      <path d="M16 0h16v16H16z" className="fill-sun" />
      <path d="M0 16h16v16H0z" className="fill-leaf" />
      <path d="M0 32v-8a8 8 0 0 1 16 0v8z" className="fill-paper-50" />
      <path d="M16 16h16v16H16z" className="fill-ink-900" />
      <circle cx="24" cy="24" r="5.44" className="fill-tomato" />
    </svg>
  );
}
