"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export interface DialItem {
  id: string;
  name: string;
  /** Printed small above the model, the way a real body is badged. */
  maker?: string;
}

/** Quiet time after the last scroll event that counts as the wheel stopping. */
const SETTLE_MS = 120;

/**
 * The model dial.
 *
 * A knurled wheel seen through a slot in the body: names pass under a red index
 * mark, and whichever one stops there is the camera you are holding. It is a
 * scroll-snap strip, so it takes a thumb flick with real momentum, and arrow
 * keys for anyone driving it from a keyboard.
 *
 * `selectedId` may match nothing — a look chosen from the full filter tray is
 * not one of the bodies on the dial — in which case no entry is marked, which
 * is honest rather than highlighting something that isn't in force.
 */
export function ProfileDial({
  items,
  selectedId,
  label = "Camera model",
  onSelect,
  className,
}: {
  items: DialItem[];
  selectedId: string;
  label?: string;
  onSelect: (id: string) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  /** A hand is on the wheel, as opposed to the wheel following a selection. */
  const turning = useRef(false);
  const settle = useRef<number | undefined>(undefined);

  useEffect(() => {
    const active = ref.current?.querySelector<HTMLElement>('[data-selected="true"]');
    active?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [selectedId]);

  useEffect(() => () => window.clearTimeout(settle.current), []);

  const selectedIndex = items.findIndex((item) => item.id === selectedId);
  const index = Math.max(0, selectedIndex);
  /** A look chosen from the full tray is not one of the bodies on the dial. */
  const onDial = selectedIndex >= 0;

  /** Selects whatever came to rest under the index mark. */
  const selectCentred = () => {
    const strip = ref.current;
    if (!strip || !turning.current) return;
    turning.current = false;
    const bounds = strip.getBoundingClientRect();
    const centre = bounds.left + bounds.width / 2;
    let nearest: string | null = null;
    let distance = Infinity;
    for (const entry of strip.querySelectorAll<HTMLElement>("[data-id]")) {
      const box = entry.getBoundingClientRect();
      const away = Math.abs(box.left + box.width / 2 - centre);
      if (away < distance) {
        distance = away;
        nearest = entry.dataset.id ?? null;
      }
    }
    if (nearest && nearest !== selectedId) onSelect(nearest);
  };

  const startTurning = () => {
    turning.current = true;
  };

  return (
    <div className={cn("drum-slot @container relative overflow-hidden rounded-[0.375rem]", className)}>
      <div
        ref={ref}
        role="radiogroup"
        aria-label={label}
        onTouchMove={startTurning}
        onWheel={startTurning}
        onScroll={() => {
          if (!turning.current) return;
          window.clearTimeout(settle.current);
          settle.current = window.setTimeout(selectCentred, SETTLE_MS);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
            event.preventDefault();
            const delta = event.key === "ArrowRight" ? 1 : -1;
            const next = (index + delta + items.length) % items.length;
            onSelect(items[next].id);
            // One stop in the tab order, and focus follows the selection — the
            // contract a radiogroup makes with a keyboard.
            ref.current?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus({
              preventScroll: true,
            });
          }
        }}
        className="no-scrollbar snap-x snap-mandatory overflow-x-auto"
      >
        {/* The knurling is on the part that scrolls, so it turns with the names. */}
        <div className="drum flex w-max px-[50cqw]">
          {items.map((item) => {
            const selected = item.id === selectedId;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={selected}
                data-selected={selected}
                data-id={item.id}
                tabIndex={selected || (!onDial && item === items[0]) ? 0 : -1}
                onClick={() => {
                  turning.current = false;
                  onSelect(item.id);
                }}
                className={cn(
                  "flex h-[3.25rem] shrink-0 snap-center flex-col items-center justify-center gap-1 whitespace-nowrap px-5 -outline-offset-4 transition-colors",
                  selected ? "text-white" : "text-[#b9b6b0] hover:text-white",
                )}
              >
                {item.maker ? (
                  <span className="font-mono text-[0.6875rem] uppercase leading-none tracking-[0.1em]">
                    {item.maker}
                  </span>
                ) : null}
                <span className="font-sans text-[0.8125rem] font-semibold leading-none">
                  {item.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <span aria-hidden className="drum-shade pointer-events-none absolute inset-0" />
      {/* The index mark, printed on the body side of the slot. */}
      <span
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 border-x-[5px] border-t-[7px] border-x-transparent border-t-[#ff5a4d]"
      />
    </div>
  );
}
