import { fontStack } from "@/lib/booth/compositor";
import {
  type AnyContext,
  canvasToBlob,
  centreCrop,
  context2d,
  createCanvas,
} from "@/lib/filters/canvas";

/**
 * A whole roll as one poster, in the same tiles as the rest of the app.
 *
 * The layout is data and is worked out without a canvas: which tile sits where,
 * what is on it, and which photographs made it. Drawing reads that and decides
 * nothing.
 */

export type PosterHue = "tomato" | "brand" | "sun" | "leaf" | "pink" | "ink-900" | "paper-50";
export type PosterShape = "square" | "circle" | "arch" | "corner" | "heel";

export interface PosterTile {
  column: number;
  row: number;
  columns: number;
  rows: number;
  ground: PosterHue;
  content:
    | { kind: "photo"; index: number; shape: PosterShape }
    | { kind: "shape"; fill: PosterHue; shape: PosterShape }
    | { kind: "title" | "count" | "date" };
}

export const POSTER_COLUMNS = 3;
/** Edge of one tile. Three across is a phone's width at full sharpness. */
const TILE = 360;

/** The text that is legible on each ground, as in `HUES`. */
const TEXT_ON: Record<PosterHue, PosterHue> = {
  tomato: "ink-900",
  brand: "paper-50",
  sun: "ink-900",
  leaf: "paper-50",
  pink: "ink-900",
  "ink-900": "paper-50",
  "paper-50": "ink-900",
};

const GROUNDS: readonly PosterHue[] = ["tomato", "brand", "sun", "leaf", "pink", "ink-900"];
const CUTS: readonly PosterShape[] = ["circle", "arch", "corner", "heel", "circle", "arch"];

const at = <T,>(list: readonly T[], index: number): T => list[index % list.length];

/**
 * Picks `slots` photographs spread evenly through the roll, so a poster covers the
 * whole evening rather than its first ten minutes. `variant` slides the choice along.
 */
export function pickPhotos(total: number, slots: number, variant: number): number[] {
  if (total <= slots) return Array.from({ length: total }, (_, i) => (i + variant) % total);
  const step = total / slots;
  return Array.from({ length: slots }, (_, i) => Math.floor(i * step + variant) % total);
}

/** Lays out a roll of `total` photographs. Each `variant` is a different poster. */
export function layoutPoster(total: number, variant = 0): { rows: number; tiles: PosterTile[] } {
  const tall = total > 6;
  // The big picture swaps sides from one variant to the next.
  const heroColumn = variant % 2 === 0 ? 0 : 1;
  const sideColumn = heroColumn === 0 ? 2 : 0;

  const small: [column: number, row: number][] = [
    [heroColumn === 0 ? 2 : 0, 0],
    [sideColumn, 1],
    [sideColumn, 2],
    [1, 3],
    ...(tall ? ([[0, 4], [1, 4], [2, 4]] as [number, number][]) : []),
  ];
  const photos = pickPhotos(total, small.length + 1, variant);

  const tiles: PosterTile[] = [
    {
      column: heroColumn,
      row: 0,
      columns: 2,
      rows: 1,
      ground: at(GROUNDS, variant + 1),
      content: { kind: "title" },
    },
    {
      column: heroColumn,
      row: 1,
      columns: 2,
      rows: 2,
      ground: at(GROUNDS, variant + 3),
      // Whole, because one photograph on the poster should be.
      content: { kind: "photo", index: photos[0] ?? 0, shape: "square" },
    },
    {
      column: 0,
      row: 3,
      columns: 1,
      rows: 1,
      ground: at(GROUNDS, variant + 2),
      content: { kind: "date" },
    },
    {
      column: 2,
      row: 3,
      columns: 1,
      rows: 1,
      ground: at(GROUNDS, variant),
      content: { kind: "count" },
    },
  ];

  small.forEach(([column, row], index) => {
    const shape = at(CUTS, index + variant);
    const ground = at(GROUNDS, variant + index * 2 + 4);
    const photo = photos[index + 1];
    tiles.push({
      column,
      row,
      columns: 1,
      rows: 1,
      ground,
      content:
        photo === undefined
          ? { kind: "shape", fill: at(GROUNDS, variant + index * 2 + 6 + 1), shape }
          : { kind: "photo", index: photo, shape },
    });
  });

  return { rows: tall ? 5 : 4, tiles };
}

/**
 * Breaks a title into lines that fit, or null if a word is too wide or it runs
 * past `maxLines`. Measuring is passed in, so this needs no canvas.
 */
export function wrapTitle(
  text: string,
  maxWidth: number,
  maxLines: number,
  measure: (line: string) => number,
): string[] | null {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    if (measure(word) > maxWidth) return null;
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && measure(joined) <= maxWidth) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  return lines.length <= maxLines ? lines : null;
}

/** Reads the palette off the page, so a poster is never in last month's colours. */
function readColours(): (hue: PosterHue) => string {
  const style = getComputedStyle(document.documentElement);
  return (hue) => style.getPropertyValue(`--color-${hue}`).trim() || "#000000";
}

function cut(ctx: AnyContext, shape: PosterShape, x: number, y: number, size: number): void {
  ctx.beginPath();
  if (shape === "circle") {
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  } else if (shape === "arch") {
    ctx.arc(x + size / 2, y + size / 2, size / 2, Math.PI, 0);
    ctx.lineTo(x + size, y + size);
    ctx.lineTo(x, y + size);
  } else if (shape === "corner") {
    ctx.moveTo(x, y + size);
    ctx.arc(x, y + size, size, -Math.PI / 2, 0);
  } else if (shape === "heel") {
    ctx.moveTo(x + size, y + size);
    ctx.arc(x + size, y + size, size, Math.PI, Math.PI * 1.5);
  } else {
    ctx.rect(x, y, size, size);
  }
  ctx.closePath();
}

export interface PosterOptions {
  title: string;
  createdAt: number;
  photos: Blob[];
  variant?: number;
}

export async function makePoster(options: PosterOptions): Promise<Blob> {
  const { photos } = options;
  const { rows, tiles } = layoutPoster(photos.length, options.variant ?? 0);
  const colour = readColours();
  const family = fontStack("sans");
  try {
    await document.fonts?.load(`800 100px ${family.split(",")[0]}`);
  } catch {
    // The fallback stack still sets a readable title.
  }

  const canvas = createCanvas(TILE * POSTER_COLUMNS, TILE * rows);
  const ctx = context2d(canvas);
  ctx.imageSmoothingQuality = "high";
  const type = (size: number, weight = 800) => {
    ctx.font = `${weight} ${size}px ${family}`;
    // Where it is not supported the letters are only set a little wider.
    if ("letterSpacing" in ctx) ctx.letterSpacing = `${-size * 0.045}px`;
  };

  for (const tile of tiles) {
    const x = tile.column * TILE;
    const y = tile.row * TILE;
    const width = tile.columns * TILE;
    const height = tile.rows * TILE;
    const pad = TILE * 0.09;
    const text = colour(TEXT_ON[tile.ground]);

    ctx.fillStyle = colour(tile.ground);
    ctx.fillRect(x, y, width, height);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    const { content } = tile;
    if (content.kind === "shape") {
      ctx.fillStyle = colour(content.fill);
      cut(ctx, content.shape, x, y, width);
      ctx.fill();
    } else if (content.kind === "photo") {
      // One at a time, and let go at once: a roll of full frames held together is
      // hundreds of megabytes.
      const photo = await createImageBitmap(photos[content.index]);
      const crop = centreCrop(photo.width, photo.height, width / height);
      ctx.save();
      cut(ctx, content.shape, x, y, width);
      ctx.clip();
      ctx.drawImage(photo, crop.sx, crop.sy, crop.sw, crop.sh, x, y, width, height);
      ctx.restore();
      photo.close();
    } else if (content.kind === "title") {
      ctx.fillStyle = text;
      const maxWidth = width - pad * 2;
      let size = 176;
      let lines: string[] | null = null;
      for (; size > 40 && !lines; size -= 8) {
        type(size);
        const fits = Math.floor((height - pad * 1.6) / (size * 0.95));
        lines = wrapTitle(options.title, maxWidth, fits, (line) => ctx.measureText(line).width);
        if (lines) break;
      }
      // One endless word. Squeezed to fit rather than cut off.
      const set = lines ?? [options.title];
      type(size);
      set.forEach((line, index) => {
        const baseline = y + height - pad * 1.1 - (set.length - 1 - index) * size * 0.95;
        ctx.fillText(line, x + pad, baseline, maxWidth);
      });
    } else if (content.kind === "count") {
      ctx.fillStyle = text;
      type(TILE * 0.13, 700);
      ctx.fillText(photos.length === 1 ? "photo" : "photos", x + pad, y + height - pad);
      type(photos.length > 99 ? TILE * 0.38 : TILE * 0.5);
      ctx.fillText(String(photos.length), x + pad * 0.8, y + height - pad - TILE * 0.17);
    } else {
      const date = new Date(options.createdAt);
      ctx.fillStyle = text;
      type(TILE * 0.13, 700);
      ctx.fillText(
        date.toLocaleDateString(undefined, { month: "short", year: "numeric" }),
        x + pad,
        y + height - pad,
        width - pad * 2,
      );
      type(TILE * 0.5);
      ctx.fillText(String(date.getDate()), x + pad * 0.8, y + height - pad - TILE * 0.17);
      // The maker's name, once, small.
      type(TILE * 0.1, 800);
      ctx.fillText("pitik", x + pad, y + pad + TILE * 0.07);
    }
  }

  return canvasToBlob(canvas, "image/jpeg", 0.92);
}
