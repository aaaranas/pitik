"use client";

import { useEffect, useMemo, useState } from "react";
import { CameraBodySurface } from "./camera-body";
import { SevenSegment } from "./readout";
import { fitBox, useElementSize } from "@/hooks/use-element-size";
import { cn } from "@/lib/utils";

/**
 * The camera body — the whole screen.
 *
 * Camera Mode is not a viewfinder with controls beneath it; it is a compact
 * camera you are holding, edge to edge, and the shutter is part of the body
 * rather than a web button sitting under it. Everything the user touches lives
 * inside this shell, passed in as slots.
 *
 * It is built from real parts — brushed metal or grained plastic, black glass,
 * a reflective LCD, rubber keys — all lit from the same place. The materials
 * are the hardware kit in globals.css; this file only assembles them.
 *
 * Two rules keep realism from violating "no fake features":
 *
 *  - Screws, seam and speaker grille are **scenery**: aria-hidden, no button
 *    semantics, no press states.
 *  - The LCD and the lamp show **real values** — the frame count, the live
 *    clock, whether the date stamp is armed, whether a photo is still saving.
 */

/** `HH:MM`, ticking like a camera back. */
function useClock(): string {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    // Starts null and fills in on the client: rendering a time during SSR would
    // hydrate to a different minute and mismatch.
    const tick = () => setNow(new Date());
    const timer = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 30_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, []);

  if (!now) return "--:--";
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export interface DigicamShellProps {
  /** Name of the selected model, printed on the glass like a real one. */
  model: string;
  /** Filter id of the model, which decides what the body is made of. */
  modelId: string;
  /** Sensor framing, so the screen is shaped like the photograph. */
  aspectRatio: number | null;
  /** Frames taken so far, shown as an exposure count. */
  shotCount: number;
  /** Remaining exposures on a disposable roll, if there is a limit. */
  shotsLeft?: number | null;
  /** Whether the date stamp is armed, shown on the readout. */
  dateStamp?: boolean;
  /** Which half of a double exposure comes next, when one is armed. */
  exposure?: 1 | 2 | null;
  /** The shutter is being held for a burst. */
  burst?: boolean;
  /** A photo is being saved. Turns the lamp amber. */
  busy?: boolean;

  /** Back control, title and torch. */
  header: React.ReactNode;
  /** The live viewfinder. */
  children: React.ReactNode;
  /** Model dial. */
  dial: React.ReactNode;
  /** Small toggles above the deck. */
  tools: React.ReactNode;
  /** Gallery, shutter and flip. */
  deck: React.ReactNode;
}

export function DigicamShell({
  model,
  modelId,
  aspectRatio,
  shotCount,
  shotsLeft,
  dateStamp,
  exposure,
  burst,
  busy,
  header,
  children,
  dial,
  tools,
  deck,
}: DigicamShellProps) {
  const clock = useClock();
  const [screenRef, screenSpace] = useElementSize<HTMLDivElement>();

  // The screen is shaped to the sensor, so what is behind the glass is the
  // photograph rather than a differently-cropped preview of it.
  const screen = useMemo(() => fitBox(screenSpace, aspectRatio), [screenSpace, aspectRatio]);

  const limited = typeof shotsLeft === "number";
  const count = limited ? Math.max(0, shotsLeft) : shotCount;

  return (
    <CameraBodySurface
      modelId={modelId}
      className={cn(
        "grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto_auto_auto_auto]",
        // Held sideways, the controls move beside the screen, where the right
        // thumb already is. Stacked, they would leave the viewfinder a sliver.
        "wide:grid-cols-[minmax(0,1fr)_20rem] wide:grid-rows-[auto_auto_auto_auto_minmax(0,1fr)] wide:gap-x-2",
      )}
    >
      <div
        className="relative flex items-center gap-1 px-3 pb-2 wide:col-start-2"
        style={{ paddingTop: "calc(var(--safe-top) + 0.625rem)" }}
      >
        {header}
      </div>

      {/* The glass spans the body whatever the sensor's shape, the way a real
          back does: the picture is a lit window in it, not a floating card. */}
      <div className="bezel panel-glass mx-4 mt-1 flex min-h-0 flex-col rounded-[0.75rem] p-2 pb-0 wide:col-start-1 wide:row-span-full wide:row-start-1 wide:my-4 wide:mr-1">
        <div ref={screenRef} className="grid min-h-0 flex-1 place-items-center">
          <div
            className="lcd-edge relative overflow-hidden rounded-[0.25rem] bg-black"
            style={{ width: screen.width || "100%", height: screen.height || "100%" }}
          >
            {children}
          </div>
        </div>
        <div className="flex h-8 shrink-0 items-center justify-between gap-3 px-1.5">
          <span className="chrome-text font-display text-base font-extrabold leading-none tracking-[-0.03em]">
            Pitik
          </span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="marking truncate !text-[#c9c6c1]">{model}</span>
            <span
              aria-hidden
              className={cn("lamp size-[7px] shrink-0 rounded-pill", busy && "animate-pulse")}
              style={busy ? ({ "--lamp": "#FFB54A" } as React.CSSProperties) : undefined}
            />
          </span>
        </div>
      </div>

      <div className="relative flex items-center gap-4 px-5 pt-5 wide:col-start-2 wide:px-4 wide:pt-1.5">
        <div className="readout flex h-8 min-w-0 flex-1 items-center justify-between gap-3 rounded-[3px] px-2.5">
          <span aria-hidden className="flex items-center gap-1.5">
            <SevenSegment value={String(count).padStart(3, "0")} className="h-[1.125rem]" />
            {limited ? <span className="marking !text-inherit">Left</span> : null}
          </span>
          {/* The zero-padded marking reads as a camera back but as gibberish to
              a screen reader, so the count is also stated plainly. */}
          <span className="sr-only" role="status">
            {limited ? `${count} shots left` : `${count} ${count === 1 ? "shot" : "shots"} taken`}
          </span>
          {/* Shown only when armed, so the readout reports the camera's real
              state rather than listing features it has. */}
          {dateStamp ? <span className="marking !text-inherit">Date</span> : null}
          {burst ? (
            <span className="marking !text-inherit" role="status">
              Burst
            </span>
          ) : null}
          {exposure ? (
            <span className="marking !text-inherit">
              <span aria-hidden>{exposure}/2</span>
              <span className="sr-only" role="status">
                {exposure === 1
                  ? "Double exposure: take the first photo"
                  : "First exposure taken. Take the second."}
              </span>
            </span>
          ) : null}
          <span className="sr-only">{clock}</span>
          <SevenSegment value={clock} className="h-[1.125rem]" />
        </div>
        <span aria-hidden className="grille h-[28px] w-[56px] shrink-0" />
      </div>

      <div className="relative px-5 pt-3.5 wide:col-start-2 wide:px-4">{dial}</div>

      <div className="relative flex items-center justify-center gap-1.5 px-3 pt-3.5 min-[380px]:gap-3 wide:col-start-2">
        {tools}
      </div>

      <div
        className="relative mt-3 flex flex-col wide:col-start-2 wide:tall:mt-5"
        style={{ paddingBottom: "calc(var(--safe-bottom) + 1rem)" }}
      >
        {/* With height to spare, a rest for the thumb fills it, and keeps the
            release down where the hand is. */}
        <span
          aria-hidden
          className="thumb-rest mx-4 mb-5 hidden min-h-0 flex-1 wide:tall:block"
        />
        <div className="relative">
          <span aria-hidden className="seam absolute inset-x-0 top-0" />
          <span aria-hidden className="screw absolute left-1.5 top-3 rotate-[24deg]" />
          <span aria-hidden className="screw absolute right-1.5 top-3 rotate-[-12deg]" />
          <div className="flex items-center justify-between px-7 pt-5">{deck}</div>
        </div>
      </div>
    </CameraBodySurface>
  );
}
