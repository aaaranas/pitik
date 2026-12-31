import type { AnyContext } from "./canvas";

/**
 * What happens to real film between the camera and the print.
 *
 * Light gets in through a worn back, dust sits on the negative, a hair is caught
 * in the scanner. None of it is part of a grade: a grade is the same every time,
 * and the point of these is that no two photographs have the same ones. So each
 * shot draws its own, from its own seed.
 *
 * The preview does not show any of it. Film never told you either.
 *
 * Everything is planned in fractions of the frame, which keeps the choice of what
 * goes wrong testable without a canvas.
 */

export type Edge = "left" | "right" | "top" | "bottom";

export interface Wear {
  leak: {
    edge: Edge;
    /** Where along the edge it is brightest, 0..1. */
    at: number;
    /** How far it reaches in, as a fraction of the frame. */
    reach: number;
    /** Half its length along the edge, as a fraction of the frame. */
    spread: number;
    strength: number;
  } | null;
  specks: { x: number; y: number; size: number; strength: number }[];
  hair: { x: number; y: number; length: number; angle: number; bend: number } | null;
  scratch: { x: number; from: number; to: number } | null;
}

/** Faces are in the middle, so a leak stops well short of it. */
export const MAX_LEAK_REACH = 0.34;

const EDGES: readonly Edge[] = ["left", "right", "right", "left", "top", "bottom"];

/** Decides what went wrong with one frame. `amount` is how battered the film is. */
export function planWear(amount: number, random: () => number): Wear {
  const wear = Math.min(1, Math.max(0, amount));
  const between = (low: number, high: number) => low + (high - low) * random();
  // Every choice is drawn whether or not it is used, so changing the odds of one
  // flaw does not reshuffle all the others.
  const leak = {
    edge: EDGES[Math.floor(random() * EDGES.length)],
    at: between(0.1, 0.9),
    reach: between(0.14, MAX_LEAK_REACH),
    spread: between(0.25, 0.7),
    strength: between(0.45, 0.85),
  };
  const hasLeak = random() < wear * 0.5;
  const hair = {
    // Near one side or the other. Across a face it reads as a scar.
    x: random() < 0.5 ? between(0.05, 0.2) : between(0.8, 0.95),
    y: between(0.05, 0.95),
    length: between(0.04, 0.1),
    angle: between(0, Math.PI * 2),
    bend: between(-0.6, 0.6),
  };
  const hasHair = random() < wear * 0.3;
  const from = between(0, 0.5);
  const scratch = { x: between(0.05, 0.95), from, to: from + between(0.2, 0.5) };
  const hasScratch = random() < wear * 0.25;

  const count = Math.round(wear * between(3, 14));
  const specks = Array.from({ length: count }, () => ({
    x: random(),
    y: random(),
    size: between(0.0006, 0.0022),
    strength: between(0.35, 0.8),
  }));

  return {
    leak: wear > 0 && hasLeak ? leak : null,
    specks,
    hair: wear > 0 && hasHair ? hair : null,
    scratch: wear > 0 && hasScratch ? scratch : null,
  };
}

export function drawWear(ctx: AnyContext, width: number, height: number, wear: Wear): void {
  const short = Math.min(width, height);

  if (wear.leak) {
    const { edge, at, reach, spread, strength } = wear.leak;
    const sideways = edge === "left" || edge === "right";
    const x = edge === "left" ? 0 : edge === "right" ? width : width * at;
    const y = edge === "top" ? 0 : edge === "bottom" ? height : height * at;
    ctx.save();
    // Light adds. It cannot darken anything it falls on.
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = strength;
    ctx.translate(x, y);
    ctx.scale(
      sideways ? width * reach : width * spread,
      sideways ? height * spread : height * reach,
    );
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, "rgb(255 214 140)");
    glow.addColorStop(0.25, "rgb(255 128 40 / 0.9)");
    glow.addColorStop(0.6, "rgb(214 40 20 / 0.45)");
    glow.addColorStop(1, "rgb(120 0 10 / 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  // Dust on a negative blocks light, so it prints pale.
  ctx.save();
  ctx.fillStyle = "#fffaf0";
  ctx.strokeStyle = "#fffaf0";
  for (const speck of wear.specks) {
    ctx.globalAlpha = speck.strength;
    ctx.beginPath();
    ctx.arc(speck.x * width, speck.y * height, Math.max(0.6, speck.size * short), 0, Math.PI * 2);
    ctx.fill();
  }

  if (wear.hair) {
    const { x, y, length, angle, bend } = wear.hair;
    const size = length * short;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = Math.max(0.8, short * 0.0012);
    ctx.lineCap = "round";
    ctx.translate(x * width, y * height);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.quadraticCurveTo(0, size * bend * 2, size, 0);
    ctx.stroke();
    ctx.restore();
  }

  if (wear.scratch) {
    const { x, from, to } = wear.scratch;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = Math.max(0.6, short * 0.0008);
    ctx.beginPath();
    // Film runs through a camera one way, so a scratch follows it.
    ctx.moveTo(x * width, from * height);
    ctx.lineTo(x * width + short * 0.002, to * height);
    ctx.stroke();
  }
  ctx.restore();
}
