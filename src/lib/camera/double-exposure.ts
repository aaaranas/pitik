import { centreCrop, context2d, createCanvas } from "@/lib/filters/canvas";

/**
 * Two photographs on one frame of film.
 *
 * Film adds light. Where one exposure is dark the other shows through, and where
 * both are bright it washes out, which is `screen`. Each is held back a little
 * first, the way anyone doing this on film would underexpose, so an ordinary pair
 * does not come out white.
 */
const HELD_BACK = 0.68;

/**
 * A frame as it looked in the viewfinder: turned round if the preview was.
 *
 * Done to each exposure as it is taken, because the camera may be flipped between
 * the two and they would otherwise need turning separately later.
 */
export async function takeExposure(
  video: HTMLVideoElement,
  mirrored: boolean,
): Promise<ImageBitmap> {
  if (!mirrored) return createImageBitmap(video);
  const canvas = createCanvas(video.videoWidth, video.videoHeight);
  const ctx = context2d(canvas);
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0);
  return createImageBitmap(canvas as ImageBitmapSource);
}

/** Lays one exposure over the other. The second decides the framing. */
export function blendExposures(first: ImageBitmap, second: ImageBitmap): CanvasImageSource {
  const canvas = createCanvas(second.width, second.height);
  const ctx = context2d(canvas);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = HELD_BACK;
  const crop = centreCrop(first.width, first.height, canvas.width / canvas.height);
  ctx.drawImage(first, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "screen";
  ctx.drawImage(second, 0, 0);
  return canvas as CanvasImageSource;
}
