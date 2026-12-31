"use client";

import { useEffect, useMemo, useRef } from "react";
import { fitBox, useElementSize } from "@/hooks/use-element-size";
import { toCssPreview } from "@/lib/filters/css";
import type { Adjustments } from "@/lib/filters/types";
import { cn } from "@/lib/utils";

/**
 * The live viewfinder.
 *
 * Every graded pixel here is produced by the compositor, not by JavaScript:
 * one CSS `filter` on the video element plus a handful of blended overlay
 * divs. Nothing in this component runs per frame, which is what lets the
 * preview hold 60fps on a mid-range phone while the sensor is streaming 4K.
 *
 * The frame is measured and sized to fit the space it is given, rather than
 * being shaped by `aspect-ratio` alone — see {@link fitBox}. An overflowing
 * viewfinder does not merely look wrong, it sits on top of the shutter and
 * swallows the taps meant for it.
 */

export interface FilteredPreviewProps {
  /** Callback ref from `useCamera().attachVideo`. */
  videoRef: React.Ref<HTMLVideoElement>;
  adjustments: Adjustments;
  mirrored: boolean;
  /** `null` fills the container with the sensor's native framing. */
  aspectRatio: number | null;
  /** Set false on low-end devices to shoot with an ungraded preview. */
  livePreview?: boolean;
  /** The first half of a double exposure, already the right way round. */
  ghost?: ImageBitmap | null;
  className?: string;
  children?: React.ReactNode;
}

export function FilteredPreview({
  videoRef,
  adjustments,
  mirrored,
  aspectRatio,
  livePreview = true,
  ghost,
  className,
  children,
}: FilteredPreviewProps) {
  // Recomputed only when the grade changes — never on a render caused by, say,
  // the shutter animation.
  const preview = useMemo(() => {
    const computed = toCssPreview(adjustments);
    return {
      ...computed,
      // Grain is dropped from the live preview. It is a tiled noise bitmap
      // composited with `overlay` across the whole frame every time the video
      // paints — by far the most expensive layer here, and the one CSS
      // approximates worst. The exported photograph still gets real grain, so
      // this keeps the rule that the preview understates rather than
      // overpromises.
      layers: computed.layers.filter((layer) => layer.kind !== "grain"),
    };
  }, [adjustments]);
  const [containerRef, containerSize] = useElementSize<HTMLDivElement>();
  const frame = useMemo(
    () => fitBox(containerSize, aspectRatio),
    [containerSize, aspectRatio],
  );

  return (
    <div ref={containerRef} className={cn("grid size-full place-items-center", className)}>
      <div
        className="relative isolate overflow-hidden rounded-[0.25rem] bg-black"
        style={{ width: frame.width || "100%", height: frame.height || "100%" }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          // Decorative: the frame's meaning is the live scene, which no alt text
          // can convey. Controls around it carry the accessible labels.
          aria-hidden
          className="size-full object-cover"
          style={{
            filter: livePreview ? preview.filter : undefined,
            transform: mirrored ? "scaleX(-1)" : undefined,
          }}
        />

        {ghost ? (
          <Ghost frame={ghost} filter={livePreview ? preview.filter : undefined} />
        ) : null}

        {livePreview
          ? preview.layers.map((layer, index) => (
              <div
                key={`${layer.kind}-${index}`}
                aria-hidden
                className="pointer-events-none absolute inset-0"
                style={{
                  background: layer.background,
                  mixBlendMode: layer.blendMode as React.CSSProperties["mixBlendMode"],
                  opacity: layer.opacity,
                }}
              />
            ))
          : null}

        {children}
      </div>
    </div>
  );
}

/**
 * The exposure already on the film, to line the next one up against.
 *
 * Painted once and then only held: a still picture at half strength, with no blend
 * mode, so it costs the live preview nothing per frame.
 */
function Ghost({ frame, filter }: { frame: ImageBitmap; filter?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scale = Math.min(1, 960 / Math.max(frame.width, frame.height));
    canvas.width = Math.round(frame.width * scale);
    canvas.height = Math.round(frame.height * scale);
    canvas.getContext("2d")?.drawImage(frame, 0, 0, canvas.width, canvas.height);
  }, [frame]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-testid="exposure-ghost"
      className="pointer-events-none absolute inset-0 size-full object-cover opacity-50"
      style={{ filter }}
    />
  );
}
