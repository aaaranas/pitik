"use client";

import { useEffect, useRef, useState } from "react";
import { useObjectUrl } from "@/hooks/use-object-url";
import { createStripPainter, type StripPainter } from "@/lib/booth/compositor";
import type { BoothTemplate, StripStyle } from "@/lib/booth/types";
import type { Adjustments } from "@/lib/filters/types";
import type { MotionClip } from "@/lib/camera/motion";
import { CLIP_HOLD_MS, CLIP_SPEED } from "@/lib/camera/motion-speed";

export interface LiveClipSource {
  /** The recording as it came off the camera. */
  clip: MotionClip;
  template: BoothTemplate;
  frames: ImageBitmap[];
  marks: number[];
  style: StripStyle;
  adjustments: Adjustments;
}

/**
 * The clip in its strip, drawn as it plays.
 *
 * Making the file takes as long as watching it. Someone who has just finished a
 * shoot wants to see it now, so this paints the same frames with the same painter
 * until the file is ready.
 */
export function LiveClip({ source, title }: { source: LiveClipSource; title: string }) {
  const { clip, template, frames, marks, style, adjustments } = source;
  const url = useObjectUrl(clip.blob);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!url || !video || !canvas) return;
    let cancelled = false;
    let handle = 0;
    let replay = 0;
    let painting: StripPainter | null = null;

    const play = () => {
      video.preservesPitch = true;
      video.playbackRate = CLIP_SPEED;
      // Refused without a recent tap: say so by showing it paused.
      void video.play().catch(() => !cancelled && setPaused(true));
    };
    const onEnded = () => {
      replay = window.setTimeout(play, CLIP_HOLD_MS);
    };
    video.addEventListener("ended", onEnded);

    void createStripPainter({ template, frames, marks, style, adjustments })
      .then((painter) => {
        const ctx = canvas.getContext("2d");
        if (cancelled || !ctx) return;
        painting = painter;
        canvas.width = painter.width;
        canvas.height = painter.height;
        const draw = () => {
          const ready = video.readyState >= 2 && !video.ended;
          painter.paint(
            ctx,
            ready ? video : null,
            video.ended ? Number.POSITIVE_INFINITY : video.currentTime * 1000,
            Boolean(clip.flip),
          );
          handle = requestAnimationFrame(draw);
        };
        draw();
        play();
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      cancelAnimationFrame(handle);
      window.clearTimeout(replay);
      video.removeEventListener("ended", onEnded);
      video.pause();
      painting?.dispose();
    };
  }, [adjustments, clip.flip, frames, marks, style, template, url]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.playbackRate = CLIP_SPEED;
      void video.play().then(
        () => setPaused(false),
        () => undefined,
      );
    } else {
      video.pause();
      setPaused(true);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={paused ? `Play the clip from ${title}` : `Pause the clip from ${title}`}
      className="relative flex h-full max-w-full items-center justify-center"
    >
      <canvas ref={canvasRef} data-testid="clip-live" className="max-h-full max-w-full" />
      {url ? (
        // Only a source for the canvas. Hidden by size, not by `display`, which
        // some browsers take as a reason to stop decoding.
        <video
          ref={videoRef}
          src={url}
          playsInline
          aria-hidden
          className="pointer-events-none absolute size-px opacity-0"
        />
      ) : null}
      {paused ? (
        <span className="absolute rounded-pill bg-ink-900 px-5 py-3 text-sm font-semibold text-paper-50">
          Tap to play
        </span>
      ) : null}
    </button>
  );
}
