import { canvasToBlob, context2d, createCanvas } from "@/lib/filters/canvas";

/**
 * Two copies of a strip on a 4x6 inch sheet.
 *
 * That is the size every photo printer and print counter takes. A strip on its own
 * is not, and comes back cropped. One cut down the middle and there is one each.
 */
const DPI = 300;
const SHORT = 4 * DPI;
const LONG = 6 * DPI;
/** Printers without borders shave a little off every edge. */
const MARGIN = 0.1 * DPI;

export interface PrintLayout {
  width: number;
  height: number;
  /** Whether the two copies are above each other, so the cut runs across. */
  stacked: boolean;
  copies: { x: number; y: number; width: number; height: number }[];
}

/** Whichever way up, and whichever way round, prints the strip largest. */
export function layoutPrint(
  stripWidth: number,
  stripHeight: number,
): PrintLayout {
  const options = [
    { width: SHORT, height: LONG, stacked: false },
    { width: LONG, height: SHORT, stacked: false },
    { width: SHORT, height: LONG, stacked: true },
    { width: LONG, height: SHORT, stacked: true },
  ].map((sheet) => {
    const cellWidth = sheet.stacked ? sheet.width : sheet.width / 2;
    const cellHeight = sheet.stacked ? sheet.height / 2 : sheet.height;
    const scale = Math.min(
      (cellWidth - MARGIN * 2) / stripWidth,
      (cellHeight - MARGIN * 2) / stripHeight,
    );
    return { ...sheet, cellWidth, cellHeight, scale };
  });
  const best = options.reduce((a, b) => (b.scale > a.scale ? b : a));
  const width = Math.round(stripWidth * best.scale);
  const height = Math.round(stripHeight * best.scale);
  return {
    width: best.width,
    height: best.height,
    stacked: best.stacked,
    copies: [0, 1].map((index) => ({
      x: Math.round(
        (best.cellWidth - width) / 2 +
          (best.stacked ? 0 : index * best.cellWidth),
      ),
      y: Math.round(
        (best.cellHeight - height) / 2 +
          (best.stacked ? index * best.cellHeight : 0),
      ),
      width,
      height,
    })),
  };
}

/** Writes the real size into a JPEG, so a computer prints it at 4x6 without asking. */
export function stampDpi(bytes: Uint8Array, dpi = DPI): void {
  const isJfif =
    bytes[2] === 0xff &&
    bytes[3] === 0xe0 &&
    bytes[6] === 0x4a &&
    bytes[7] === 0x46;
  if (!isJfif) return;
  bytes.set([1, dpi >> 8, dpi & 0xff, dpi >> 8, dpi & 0xff], 13);
}

export async function makePrintSheet(strip: Blob): Promise<Blob> {
  const picture = await createImageBitmap(strip);
  try {
    const layout = layoutPrint(picture.width, picture.height);
    const canvas = createCanvas(layout.width, layout.height);
    const ctx = context2d(canvas);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, layout.width, layout.height);
    ctx.imageSmoothingQuality = "high";
    for (const { x, y, width, height } of layout.copies) {
      ctx.drawImage(picture, x, y, width, height);
    }
    // Where to cut.
    ctx.strokeStyle = "#b8b8b8";
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 12]);
    ctx.beginPath();
    if (layout.stacked) {
      ctx.moveTo(0, layout.height / 2);
      ctx.lineTo(layout.width, layout.height / 2);
    } else {
      ctx.moveTo(layout.width / 2, 0);
      ctx.lineTo(layout.width / 2, layout.height);
    }
    ctx.stroke();

    const blob = await canvasToBlob(canvas, "image/jpeg", 0.95);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    stampDpi(bytes);
    return new Blob([bytes], { type: "image/jpeg" });
  } finally {
    picture.close();
  }
}
