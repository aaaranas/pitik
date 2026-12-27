import { cn } from "@/lib/utils";

/**
 * The poster kit: flat colour squares, and four shapes a photograph is cut to.
 *
 * Each hue pairs a ground with the only text colour that is legible on it, so a
 * tile cannot be assembled out of a mismatched pair. Tomato takes ink, never
 * white: white on it is under 3:1.
 */
export const HUES = {
  tomato: "bg-tomato text-ink-900",
  blue: "bg-brand text-paper-50",
  sun: "bg-sun text-ink-900",
  leaf: "bg-leaf text-paper-50",
  pink: "bg-pink text-ink-900",
  ink: "bg-ink-900 text-paper-50",
} as const;
export type Hue = keyof typeof HUES;

/** Ordered so that neighbours differ in two, three, four and five columns. */
const ORDER: readonly Hue[] = ["tomato", "blue", "sun", "leaf", "pink", "ink"];

export function hueAt(index: number): Hue {
  return ORDER[index % ORDER.length];
}

export const SHAPES = {
  square: "",
  circle: "rounded-[50%]",
  arch: "rounded-[50%_50%_0_0]",
  corner: "rounded-[0_100%_0_0]",
  heel: "rounded-[100%_0_0_0]",
} as const;
export type Shape = keyof typeof SHAPES;

const FILL: Record<Hue, string> = {
  tomato: "bg-tomato",
  blue: "bg-brand",
  sun: "bg-sun",
  leaf: "bg-leaf",
  pink: "bg-pink",
  ink: "bg-ink-900",
};

/** A square of ground with a flat shape cut out of a second colour. Scenery. */
export function ShapeTile({
  ground,
  fill,
  shape,
  className,
}: {
  ground: Hue;
  fill: Hue;
  shape: Shape;
  className?: string;
}) {
  return (
    <span aria-hidden className={cn("block aspect-square", FILL[ground], className)}>
      <span className={cn("block size-full", FILL[fill], SHAPES[shape])} />
    </span>
  );
}

/** Four tiles in a row, for a screen with no photographs of its own. */
export function ShapeStrip({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("grid grid-cols-4", className)}>
      <ShapeTile ground="blue" fill="pink" shape="corner" />
      <ShapeTile ground="sun" fill="tomato" shape="circle" />
      <ShapeTile ground="pink" fill="leaf" shape="arch" />
      <ShapeTile ground="ink" fill="sun" shape="heel" />
    </div>
  );
}
