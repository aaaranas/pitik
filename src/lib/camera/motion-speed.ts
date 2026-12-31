import type { StripPainter } from "@/lib/booth/compositor";
import {
  isWithinMotionBudget,
  type MotionClip,
  motionBitrateFor,
  motionCandidates,
  pickMotionMimeType,
} from "./motion";

/**
 * Putting a booth clip into its strip, at speed.
 *
 * A mall photobooth hands you a recap: the strip itself, moving, already sped
 * up. Matching that means genuinely re-encoding, because `MediaRecorder` stamps
 * frames with wall-clock time and knows nothing about the strip.
 *
 * The method: play the clip back at speed, paint each frame of it into the strip
 * on a canvas, capture that canvas as a stream, and record it. Audio rides along
 * through a WebAudio graph with `preservesPitch` on, so voices speed up without
 * turning into chipmunks.
 *
 * This costs roughly `duration / rate` seconds of real time, which is why the
 * caller runs it behind the editor and, if need be, behind the next screen,
 * rather than making anyone wait after tapping save.
 *
 * Like everything else in the recording path, it fails by returning null. The
 * original clip is always kept if this cannot run.
 */

/** How much faster the exported clip plays than it was shot. */
export const CLIP_SPEED = 1.5;

/** How long the finished strip stays up at the end, before the clip loops. */
export const CLIP_HOLD_MS = 1000;

/**
 * How long to wait for audio to be allowed. iOS leaves `resume()` pending for
 * ever when it is not, rather than rejecting it.
 */
const AUDIO_RESUME_MS = 500;

/** Frame rate to capture the re-encode at. */
const CAPTURE_FPS = 30;

/**
 * How long to allow before giving up, in ms.
 *
 * The work is inherently real-time — it plays the clip through — so the budget
 * is the playback duration plus a fixed allowance for decode and encode.
 */
export function speedUpTimeoutMs(durationMs: number, rate = CLIP_SPEED): number {
  return Math.round(durationMs / rate) + 10_000;
}

function once(target: EventTarget, event: string): Promise<void> {
  return new Promise((resolve) => target.addEventListener(event, () => resolve(), { once: true }));
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Returns `clip` playing inside its strip, `rate` times faster and turned round if
 * it was shot against a mirrored preview.
 *
 * Resolves to null if the browser cannot do it, if it was aborted or interrupted,
 * if the result is unusable, or if it exceeds the storage budget. In every case
 * the caller keeps the original rather than ending up with nothing.
 */
export async function frameClip(
  clip: MotionClip,
  painter: StripPainter,
  options: { rate?: number; signal?: AbortSignal } = {},
): Promise<MotionClip | null> {
  const { rate = CLIP_SPEED, signal } = options;
  if (typeof window === "undefined" || typeof window.MediaRecorder === "undefined") return null;
  if (rate <= 0 || signal?.aborted) return null;

  const url = URL.createObjectURL(clip.blob);
  const video = document.createElement("video");
  let audioContext: AudioContext | null = null;
  let captured: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let running = true;

  const aborted = new Promise<void>((resolve) => {
    signal?.addEventListener("abort", () => resolve(), { once: true });
  });

  try {
    video.src = url;
    video.playsInline = true;
    // Without this, speeding the clip up raises every voice a fifth.
    video.preservesPitch = true;
    video.playbackRate = rate;

    await Promise.race([once(video, "loadedmetadata"), once(video, "error"), aborted]);
    if (!video.videoWidth || !video.videoHeight || signal?.aborted) return null;
    // Loading a source resets the rate.
    video.playbackRate = rate;

    const canvas = document.createElement("canvas");
    canvas.width = painter.width;
    canvas.height = painter.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    captured = canvas.captureStream(CAPTURE_FPS);

    // Route audio through a graph rather than the speakers: the element is
    // playing at speed purely to be re-recorded, and nobody wants to hear it.
    let hasAudio = false;
    try {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        audioContext = new Ctor();
        await Promise.race([audioContext.resume(), wait(AUDIO_RESUME_MS)]);
        if (audioContext.state === "running") {
          const source = audioContext.createMediaElementSource(video);
          const destination = audioContext.createMediaStreamDestination();
          source.connect(destination);
          for (const track of destination.stream.getAudioTracks()) {
            captured.addTrack(track);
            hasAudio = true;
          }
        }
      }
    } catch {
      // A clip with no audio track, or an engine that refuses the graph. The
      // re-encode carries on silently rather than failing.
    }
    // Nothing is carrying the sound away, so it would come out of the speaker.
    if (!hasAudio) video.muted = true;

    const mimeType = pickMotionMimeType(
      (type) => MediaRecorder.isTypeSupported(type),
      motionCandidates(hasAudio),
    );
    if (!mimeType) return null;

    const targetDurationMs = Math.round(clip.durationMs / rate) + CLIP_HOLD_MS;
    recorder = new MediaRecorder(captured, {
      mimeType,
      videoBitsPerSecond: motionBitrateFor(targetDurationMs),
    });

    const chunks: Blob[] = [];
    let failed = false;
    recorder.ondataavailable = (event) => {
      if (event.data?.size) chunks.push(event.data);
    };
    recorder.onerror = () => {
      failed = true;
    };
    const finished = once(recorder, "stop");

    const flip = Boolean(clip.flip);
    painter.paint(ctx, video, 0, flip);

    // Listened for before playing: a very short clip can end first.
    const ended = once(video, "ended");
    if (signal?.aborted) return null;
    recorder.start(500);
    try {
      await video.play();
    } catch {
      // Sound without a recent tap can be refused. A silent clip beats none.
      video.muted = true;
      await video.play();
    }

    // Pump frames into the canvas for the whole playback. `captureStream` only
    // emits when something is drawn, so this loop *is* the video track.
    const supportsFrameCallback = "requestVideoFrameCallback" in video;
    const draw = () => {
      if (!running || video.ended) return;
      painter.paint(ctx, video, video.currentTime * 1000, flip);
      if (supportsFrameCallback) video.requestVideoFrameCallback(draw);
      else requestAnimationFrame(draw);
    };
    draw();

    // Whichever comes first: the clip runs out, or the time allowed for it does.
    await Promise.race([ended, wait(speedUpTimeoutMs(clip.durationMs, rate)), aborted]);
    // Cut short, by a backgrounded page or a changed mind. Half a clip is worse
    // than the original.
    if (!video.ended || signal?.aborted) return null;

    // Hold on the finished strip. Redrawn, because a still canvas emits nothing.
    running = false;
    const holdUntil = performance.now() + CLIP_HOLD_MS;
    while (performance.now() < holdUntil && !signal?.aborted) {
      painter.paint(ctx, null, Number.POSITIVE_INFINITY, flip);
      await wait(1000 / CAPTURE_FPS);
    }

    if (recorder.state !== "inactive") {
      recorder.stop();
      await finished;
    }

    if (failed || chunks.length === 0 || signal?.aborted) return null;
    const blob = new Blob(chunks, { type: mimeType });
    if (!isWithinMotionBudget(blob.size)) return null;

    return { blob, mimeType, durationMs: targetDurationMs, speed: rate };
  } catch {
    return null;
  } finally {
    running = false;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
    for (const track of captured?.getTracks() ?? []) track.stop();
    void audioContext?.close().catch(() => undefined);
  }
}
