import { type AnyCanvas, context2d, createCanvas } from "@/lib/filters/canvas";
import { createLiveGrader } from "@/lib/filters/live";
import type { Adjustments } from "@/lib/filters/types";
import {
  isWithinMotionBudget,
  type MotionClip,
  motionCandidates,
  pickMotionMimeType,
} from "./motion";

/**
 * Holding the shutter down.
 *
 * The press takes its photograph exactly as a tap does. Keep holding and the
 * moments after it are kept too, as a clip that runs forwards and back for ever.
 * The clip is attached to that photograph, so a burst is still one shot on a
 * disposable roll and one frame on the sheet.
 *
 * As with every recording here, nothing in this file may cost anyone the photo:
 * it fails by coming back empty.
 */

/** Held this long, a press is a burst and not a tap. */
export const HOLD_MS = 350;
export const BURST_MAX_FRAMES = 24;
/** Fewer than this is a twitch, not a clip. */
const MIN_FRAMES = 4;
const GRAB_EVERY_MS = 100;
/** Played back slightly quicker than it was taken. */
const SHOW_FOR_MS = 80;
/** A clip much shorter than this is over before whoever you sent it to has looked. */
const MIN_CLIP_MS = 3000;
const MAX_EDGE = 720;

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)));

/** Forwards then back, without holding on either end, for at least `minSteps`. */
export function loopOrder(count: number, minSteps = 0): number[] {
  if (count < 2) return count ? [0] : [];
  const once = [
    ...Array.from({ length: count }, (_, i) => i),
    ...Array.from({ length: count - 2 }, (_, i) => count - 2 - i),
  ];
  const times = Math.max(1, Math.ceil(minSteps / once.length));
  return Array.from({ length: times }, () => once).flat();
}

/** H.264 refuses odd dimensions. */
const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);

/**
 * Grabs frames for as long as the shutter is held. Empty for a tap.
 *
 * The frames are small copies already turned the right way round, so a full burst
 * is a few tens of megabytes and none of it is the sensor's own memory.
 */
export async function shootBurst(
  video: HTMLVideoElement,
  released: Promise<void>,
  mirrored: boolean,
  onStart: () => void,
): Promise<AnyCanvas[]> {
  let held = true;
  void released.then(() => {
    held = false;
  });
  await Promise.race([released, wait(HOLD_MS)]);
  if (!held) return [];
  onStart();

  const frames: AnyCanvas[] = [];
  const startedAt = performance.now();
  try {
    while (held && frames.length < BURST_MAX_FRAMES && video.videoWidth) {
      const scale = Math.min(
        1,
        MAX_EDGE / Math.max(video.videoWidth, video.videoHeight),
      );
      const frame = createCanvas(
        even(video.videoWidth * scale),
        even(video.videoHeight * scale),
      );
      const ctx = context2d(frame);
      if (mirrored) {
        ctx.translate(frame.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, frame.width, frame.height);
      frames.push(frame);
      await wait(startedAt + frames.length * GRAB_EVERY_MS - performance.now());
    }
  } catch {
    // Whatever was caught before the camera went away is still worth having.
  }
  return frames.length >= MIN_FRAMES ? frames : [];
}

async function encode(
  frames: AnyCanvas[],
  adjustments: Adjustments,
): Promise<MotionClip | null> {
  if (!frames.length || typeof window === "undefined" || !window.MediaRecorder)
    return null;
  const mimeType = pickMotionMimeType(
    (type) => MediaRecorder.isTypeSupported(type),
    motionCandidates(false),
  );
  if (!mimeType) return null;

  const { width, height } = frames[0];
  const grader = createLiveGrader(adjustments);
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const show = (index: number) =>
      ctx.drawImage(
        grader.grade(frames[index] as CanvasImageSource, width / height),
        0,
        0,
        width,
        height,
      );
    show(0);

    stream = canvas.captureStream(30);
    recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 4_000_000,
    });
    const chunks: Blob[] = [];
    let failed = false;
    recorder.ondataavailable = (event) => {
      if (event.data?.size) chunks.push(event.data);
    };
    recorder.onerror = () => {
      failed = true;
    };
    const stopped = new Promise((resolve) => {
      recorder!.onstop = resolve;
    });
    recorder.start(500);

    const order = loopOrder(frames.length, MIN_CLIP_MS / SHOW_FOR_MS);
    const startedAt = performance.now();
    for (const [step, index] of order.entries()) {
      // In the background the timers slow to a crawl, and so would the clip.
      if (document.hidden) return null;
      show(index);
      await wait(startedAt + (step + 1) * SHOW_FOR_MS - performance.now());
    }
    const durationMs = Math.round(performance.now() - startedAt);
    recorder.stop();
    await stopped;

    const blob = new Blob(chunks, { type: mimeType });
    if (failed || !isWithinMotionBudget(blob.size)) return null;
    return { blob, mimeType, durationMs, speed: 1 };
  } catch {
    return null;
  } finally {
    if (recorder && recorder.state !== "inactive") recorder.stop();
    for (const track of stream?.getTracks() ?? []) track.stop();
    grader.dispose();
  }
}

let last: Promise<unknown> = Promise.resolve();

/** Turns a burst into its looping clip. One at a time, however many are waiting. */
export function encodeBurst(
  frames: AnyCanvas[],
  adjustments: Adjustments,
): Promise<MotionClip | null> {
  const clip = last.then(() => encode(frames, adjustments));
  last = clip;
  return clip;
}
