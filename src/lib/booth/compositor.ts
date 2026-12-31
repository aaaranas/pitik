import { type AnyCanvas, type AnyContext, canvasToBlob, context2d, createCanvas } from "@/lib/filters/canvas";
import { createLiveGrader, type LiveGrader } from "@/lib/filters/live";
import type { Adjustments } from "@/lib/filters/types";
import { type BoothSlot, type BoothTemplate, PAPERS, type StripStyle } from "./types";

/**
 * Renders a booth template plus a set of frames into one printable image.
 *
 * The compositor is template-agnostic on purpose — it reads geometry, it does
 * not know what "Classic 4" is. Everything that makes a layout distinctive
 * lives in the template data.
 */

export interface ComposeOptions {
  template: BoothTemplate;
  /** One per slot, in shooting order. Fewer than `shots` leaves wells empty. */
  frames: CanvasImageSource[];
  style: StripStyle;
  date?: Date;
  /** Multiplies the template's native size. 2 gives a print-ready export. */
  scale?: number;
}

/**
 * Canvas cannot read `var(--font-display)`, and next/font family names are
 * hashed at build time, so a hard-coded family here would silently fall back
 * to the generic. Ask the document what the variable actually resolved to and
 * keep a real stack behind it for workers and tests, where there is no
 * document at all.
 */
const FONT_FALLBACKS: Record<StripStyle["captionFont"], string> = {
  // A rounded sans, so a serif fallback would print a visibly different
  // strip wherever there is no document to read the real family from.
  display: "ui-rounded, ui-sans-serif, system-ui, sans-serif",
  sans: "ui-sans-serif, system-ui, sans-serif",
  mono: 'ui-monospace, "SF Mono", Menlo, monospace',
  serif: "ui-serif, Georgia, serif",
  hand: "cursive",
  script: "cursive",
};

/**
 * Optical size correction.
 *
 * These faces set at very different x-heights. Cormorant and Dancing Script
 * are far smaller than Archivo at the same pixel size, so a caption would
 * visibly shrink just by choosing them. The multiplier keeps a caption the
 * same visual weight whichever face is picked; BoothCaption.size keeps
 * meaning what it always meant.
 */
const FONT_SCALE: Record<StripStyle["captionFont"], number> = {
  display: 1,
  sans: 1,
  mono: 0.95,
  serif: 1.18,
  hand: 1.22,
  script: 1.2,
};

export function captionScale(kind: StripStyle["captionFont"]): number {
  return FONT_SCALE[kind];
}

/** Exported for the unit suite: the no-document path is the one that bites. */
export function fontStack(kind: StripStyle["captionFont"]): string {
  const fallback = FONT_FALLBACKS[kind];
  if (typeof document === "undefined") return fallback;
  const loaded = getComputedStyle(document.documentElement)
    .getPropertyValue(`--font-${kind}`)
    .trim();
  return loaded ? `${loaded}, ${fallback}` : fallback;
}

function roundedRect(
  ctx: AnyContext,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/**
 * Draws one frame into its well, cropped to fill.
 *
 * Cover-fit rather than contain: a booth print with letterboxed photos looks
 * like a bug. The centre of the frame is what people composed for, so that is
 * what survives the crop.
 */
function drawSlot(
  ctx: AnyContext,
  slot: BoothSlot,
  source: CanvasImageSource,
  scale: number,
  flip = false,
): void {
  const x = slot.x * scale;
  const y = slot.y * scale;
  const width = slot.width * scale;
  const height = slot.height * scale;
  const radius = (slot.radius ?? 0) * scale;

  const sourceWidth =
    "videoWidth" in source && source.videoWidth
      ? source.videoWidth
      : Number((source as { width: number }).width);
  const sourceHeight =
    "videoHeight" in source && source.videoHeight
      ? source.videoHeight
      : Number((source as { height: number }).height);
  if (!sourceWidth || !sourceHeight) return;

  const slotAspect = width / height;
  const sourceAspect = sourceWidth / sourceHeight;
  let sx = 0;
  let sy = 0;
  let sw = sourceWidth;
  let sh = sourceHeight;
  if (sourceAspect > slotAspect) {
    sw = sourceHeight * slotAspect;
    sx = (sourceWidth - sw) / 2;
  } else {
    sh = sourceWidth / slotAspect;
    sy = (sourceHeight - sh) / 2;
  }

  ctx.save();
  if (slot.rotate) {
    ctx.translate(x + width / 2, y + height / 2);
    ctx.rotate((slot.rotate * Math.PI) / 180);
    ctx.translate(-(x + width / 2), -(y + height / 2));
  }
  if (radius > 0) {
    roundedRect(ctx, x, y, width, height, radius);
    ctx.clip();
  }
  if (flip) {
    ctx.translate(x * 2 + width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, sx, sy, sw, sh, x, y, width, height);
  ctx.restore();
}

function drawSlotBorder(
  ctx: AnyContext,
  template: BoothTemplate,
  slot: BoothSlot,
  scale: number,
): void {
  if (!template.slotBorder) return;
  ctx.save();
  ctx.strokeStyle = template.slotBorder.color;
  ctx.lineWidth = template.slotBorder.width * scale;
  roundedRect(
    ctx,
    slot.x * scale,
    slot.y * scale,
    slot.width * scale,
    slot.height * scale,
    (slot.radius ?? 0) * scale,
  );
  ctx.stroke();
  ctx.restore();
}

/** Empty wells get a faint tone so an abandoned sequence still reads as a print. */
function drawEmptySlot(ctx: AnyContext, slot: BoothSlot, scale: number, ink: string): void {
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = ink;
  roundedRect(
    ctx,
    slot.x * scale,
    slot.y * scale,
    slot.width * scale,
    slot.height * scale,
    (slot.radius ?? 0) * scale,
  );
  ctx.fill();
  ctx.restore();
}

function formatStripDate(date: Date): string {
  return date
    .toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" })
    .toUpperCase();
}

export function composeStrip(options: ComposeOptions): AnyCanvas {
  const { template, frames, style } = options;
  const scale = options.scale ?? 2;
  const paper = PAPERS[style.paper] ?? PAPERS[template.defaultPaper];
  const width = Math.round(template.width * scale);
  const height = Math.round(template.height * scale);

  const canvas = createCanvas(width, height);
  const ctx = context2d(canvas);
  ctx.imageSmoothingQuality = "high";

  // Paper. Rounded corners are drawn by clipping, so the exported PNG has real
  // transparency outside them rather than a fake white corner.
  if (style.rounded) {
    roundedRect(ctx, 0, 0, width, height, 18 * scale);
    ctx.clip();
  }
  if (paper.gradient) {
    const wash = ctx.createLinearGradient(0, 0, 0, height);
    wash.addColorStop(0, paper.gradient[0]);
    wash.addColorStop(1, paper.gradient[1]);
    ctx.fillStyle = wash;
  } else {
    ctx.fillStyle = paper.background;
  }
  ctx.fillRect(0, 0, width, height);

  template.slots.forEach((slot, index) => {
    const frame = frames[index];
    if (frame) drawSlot(ctx, slot, frame, scale);
    else drawEmptySlot(ctx, slot, scale, paper.ink);

    drawSlotBorder(ctx, template, slot, scale);

    if (template.numbered) {
      const size = Math.max(10, 13 * scale);
      ctx.save();
      ctx.font = `${size}px ${fontStack("mono")}`;
      ctx.fillStyle = paper.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(
        String(index + 1).padStart(2, "0"),
        slot.x * scale + 6 * scale,
        (slot.y + slot.height) * scale + 4 * scale,
      );
      ctx.restore();
    }
  });

  if (style.keyline) {
    const inset = 14 * scale;
    ctx.save();
    ctx.strokeStyle = paper.muted;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = Math.max(1, scale);
    roundedRect(ctx, inset, inset, width - inset * 2, height - inset * 2, 10 * scale);
    ctx.stroke();
    ctx.restore();
  }

  const caption = template.caption;
  if (caption && style.caption.trim()) {
    const text = style.caption.trim().slice(0, caption.maxLength);
    ctx.save();
    ctx.font = `${caption.size * scale * captionScale(style.captionFont)}px ${fontStack(style.captionFont)}`;
    ctx.fillStyle = paper.ink;
    ctx.textAlign = caption.align;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(text, caption.x * scale, caption.y * scale);
    ctx.restore();
  }

  if (style.showDate) {
    const size = Math.max(11, 15 * scale);
    ctx.save();
    ctx.font = `${size}px ${fontStack("mono")}`;
    ctx.fillStyle = paper.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(
      formatStripDate(options.date ?? new Date()),
      width / 2,
      height - 18 * scale,
    );
    ctx.restore();
  }

  return canvas;
}

export interface ComposedStrip {
  blob: Blob;
  thumb: Blob;
  width: number;
  height: number;
}

/**
 * Canvas draws with a generic when the chosen face has not loaded yet, and
 * says nothing about it. The interface never uses the caption-only faces, so
 * they download lazily — without this, the first strip composed after picking
 * Serif, Handwritten or Script would render in the wrong font silently.
 */
async function ensureCaptionFont(kind: StripStyle["captionFont"], px: number): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  // document.fonts.load wants a single family, not a stack.
  const family = fontStack(kind).split(",")[0]?.trim();
  if (!family) return;
  try {
    await document.fonts.load(`${Math.max(1, Math.round(px))}px ${family}`);
  } catch {
    // A face that refuses to load is not a reason to fail an export —
    // the fallback stack still draws a readable caption.
  }
}

/** Composes and encodes. PNG keeps the rounded corners' transparency intact. */
export async function exportStrip(
  options: ComposeOptions & { format?: "png" | "jpeg" },
): Promise<ComposedStrip> {
  await ensureCaptionFont(
    options.style.captionFont,
    (options.template.caption?.size ?? 16) * (options.scale ?? 1),
  );
  const canvas = composeStrip(options);
  const format = options.format ?? "png";
  const blob = await canvasToBlob(
    canvas,
    format === "png" ? "image/png" : "image/jpeg",
    0.94,
  );

  const thumbScale = Math.min(1, 640 / Math.max(canvas.width, canvas.height));
  const thumbCanvas = createCanvas(
    Math.round(canvas.width * thumbScale),
    Math.round(canvas.height * thumbScale),
  );
  const thumbCtx = context2d(thumbCanvas);
  thumbCtx.imageSmoothingQuality = "high";
  thumbCtx.drawImage(canvas as CanvasImageSource, 0, 0, thumbCanvas.width, thumbCanvas.height);

  return {
    blob,
    thumb: await canvasToBlob(thumbCanvas, "image/jpeg", 0.8),
    width: canvas.width,
    height: canvas.height,
  };
}

// ------------------------------------------------------------- the moving strip

/** Longest edge of a framed clip. A tall strip is mostly height. */
const CLIP_MAX_EDGE = 1600;

/** How long a well stays white as its photograph is taken, in ms of footage. */
const FLASH_MS = 260;

/**
 * Which wells are still moving at a given moment.
 *
 * `marks` holds when each photograph was taken, in ms from the start of the
 * recording. A well plays the footage until its own shutter fires and holds its
 * photograph from then on.
 */
export function movingSlots(marks: readonly number[], atMs: number): number[] {
  return marks.flatMap((mark, index) => (atMs < mark ? [index] : []));
}

export interface StripPainter {
  width: number;
  height: number;
  /** Draws the strip as it stood `atMs` into the shoot. */
  paint: (
    ctx: CanvasRenderingContext2D,
    footage: CanvasImageSource | null,
    atMs: number,
    flip: boolean,
  ) => void;
  /** Gives back the graphics memory the look is drawn with. */
  dispose: () => void;
}

/**
 * The strip as a moving picture.
 *
 * The finished strip is composed once, by the same code that prints it, and the
 * footage is laid over the wells that have not been shot yet. So the clip cannot
 * disagree with the print, and each frame costs a few draws and no more.
 *
 * Everything it needs from `frames` is read before this resolves. The bitmaps can
 * be closed afterwards, which is what lets a clip finish after the editor has gone.
 */
export async function createStripPainter(options: {
  template: BoothTemplate;
  frames: CanvasImageSource[];
  marks: readonly number[];
  style: StripStyle;
  /** The look the photographs were taken with, for the footage around them. */
  adjustments?: Adjustments;
}): Promise<StripPainter> {
  const { template, frames, marks } = options;
  const scale = Math.min(1, CLIP_MAX_EDGE / Math.max(template.width, template.height));
  await ensureCaptionFont(options.style.captionFont, (template.caption?.size ?? 16) * scale);

  // Video has no transparency, so rounded paper would come out with black corners.
  const finished = composeStrip({
    template,
    frames,
    style: { ...options.style, rounded: false },
    scale,
  });
  const aspect = template.slots[0].width / template.slots[0].height;
  let grader: LiveGrader | null = null;

  return {
    // H.264 refuses odd dimensions.
    width: finished.width - (finished.width % 2),
    height: finished.height - (finished.height % 2),
    paint(ctx, footage, atMs, flip) {
      ctx.drawImage(finished as CanvasImageSource, 0, 0);
      const moving = footage ? movingSlots(marks, atMs) : [];
      if (footage && moving.length) {
        if (options.adjustments) grader ??= createLiveGrader(options.adjustments);
        const graded = grader ? grader.grade(footage, aspect) : footage;
        for (const index of moving) {
          const slot = template.slots[index];
          if (!slot) continue;
          drawSlot(ctx, slot, graded, scale, flip);
          drawSlotBorder(ctx, template, slot, scale);
        }
      }
      marks.forEach((mark, index) => {
        const slot = template.slots[index];
        const since = atMs - mark;
        if (!slot || since < 0 || since >= FLASH_MS) return;
        ctx.save();
        ctx.globalAlpha = 1 - since / FLASH_MS;
        ctx.fillStyle = "#ffffff";
        roundedRect(
          ctx,
          slot.x * scale,
          slot.y * scale,
          slot.width * scale,
          slot.height * scale,
          (slot.radius ?? 0) * scale,
        );
        ctx.fill();
        ctx.restore();
      });
    },
    dispose() {
      grader?.dispose();
      grader = null;
    },
  };
}
