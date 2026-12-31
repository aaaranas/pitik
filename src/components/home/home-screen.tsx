"use client";

import { ArrowRight, LayoutGrid, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { COVER_SHAPE } from "@/components/roll/roll-card";
import { NewRollSheet } from "@/components/roll/new-roll-sheet";
import { InstallBand } from "@/components/pwa/install-tip";
import { useSession } from "@/components/providers/session-provider";
import { HUES, hueAt, SHAPES, ShapeTile, type Hue, type Shape } from "@/components/ui/tiles";
import { useMinute } from "@/hooks/use-now";
import { useObjectUrl } from "@/hooks/use-object-url";
import { useRecentCaptures, useRollCounts, useRollCovers, useRolls } from "@/hooks/use-store";
import { isDeveloping, type Capture, type Roll } from "@/lib/db/types";
import { cn, formatCount, formatTimeUntil, relativeDay } from "@/lib/utils";

/**
 * Home: a poster made of whatever you have shot.
 *
 * One wall of square tiles, edge to edge. The name is spelled through it and
 * your latest photographs fill the gaps, each cut to a shape. Until there are
 * photographs the shapes stand on their own, so an empty app is already a
 * finished picture rather than a set of holes.
 *
 * Three tiles across on a phone and six where there is width. The order is the
 * same in both, and the name reads correctly in both.
 *
 * There are no statistics here and there never should be — nobody opens a
 * camera to review their usage.
 */

/** Enough to jump back into something recent; the rest is a tap away. */
const ROLLS_ON_HOME = 6;
/** Photographs woven through the name, then a row of more. */
const WOVEN = 4;
const MORE = 5;

const TILE = "relative block aspect-square overflow-hidden @container";
const LABEL =
  "absolute inset-x-[9%] bottom-[8%] text-[clamp(0.9375rem,12.5cqw,1.5rem)] font-bold leading-[1.05] tracking-[-0.03em]";
const PRESS = "transition-[filter] duration-150 hover:brightness-95 active:brightness-90 -outline-offset-4";

export function HomeScreen() {
  const [newRollOpen, setNewRollOpen] = useState(false);
  const { data: rolls } = useRolls();
  const counts = useRollCounts(rolls);
  const covers = useRollCovers(rolls);
  const { data: captures, loading } = useRecentCaptures(24);
  const { activeRollId } = useSession();
  const now = useMinute();

  const activeRoll = rolls.find((roll) => roll.id === activeRollId);
  const shelf = [
    ...(activeRoll ? [activeRoll] : []),
    ...rolls.filter((roll) => roll.id !== activeRollId),
  ].slice(0, ROLLS_ON_HOME);

  // A disposable is a promise not to look. Its photographs stay off this page.
  const hidden = new Set(rolls.filter((roll) => isDeveloping(roll, now)).map((roll) => roll.id));
  const photos = captures.filter((capture) => !hidden.has(capture.rollId));
  const more = photos.slice(WOVEN, WOVEN + MORE);
  const rollIds = new Set(rolls.map((roll) => roll.id));
  const place = (capture: Capture) =>
    rollIds.has(capture.rollId) ? `/rolls/${capture.rollId}` : "/rolls?tab=camera";
  const camera = activeRoll ? `/camera?roll=${activeRoll.id}` : "/camera";

  const woven = (index: number, ground: Hue, fill: Hue, shape: Shape) => {
    const capture = photos[index];
    return capture ? (
      <PhotoTile capture={capture} href={place(capture)} ground={ground} shape={shape} />
    ) : (
      <ShapeTile ground={ground} fill={fill} shape={shape} />
    );
  };

  return (
    <div className="mx-auto min-h-full w-full max-w-[96rem]" style={{ paddingTop: "var(--safe-top)" }}>
      <h1 className="sr-only">Pitik</h1>

      <div className="grid grid-cols-3 rail:grid-cols-6">
        <Letter hue="blue">p</Letter>
        {woven(0, "pink", "leaf", "circle")}
        <Letter hue="tomato" className="text-pink">i</Letter>
        {woven(1, "sun", "blue", "arch")}
        <Letter hue="ink" className="text-sun">t</Letter>
        {/* The shutter, as a tile. Same colour and same job as the one below. */}
        <Link
          href={camera}
          aria-label="Open the camera"
          className="group relative block aspect-square bg-paper-50 -outline-offset-4"
        >
          <span
            aria-hidden
            className="absolute inset-[17%] rounded-pill bg-tomato transition-transform duration-200 ease-out group-hover:scale-[1.06] group-active:scale-90"
          />
        </Link>
        <Letter hue="leaf" className="text-pink">i</Letter>
        {woven(2, "tomato", "ink", "corner")}
        <Letter hue="sun" className="text-brand">k</Letter>

        <button
          type="button"
          onClick={() => setNewRollOpen(true)}
          className={cn(TILE, HUES.pink, PRESS, "text-left")}
        >
          <Plus className="absolute right-[9%] top-[9%] size-[clamp(1.5rem,23cqw,2.75rem)]" aria-hidden />
          <span className={LABEL}>
            Start
            <br /> a roll
          </span>
        </button>
        <Link href="/booth" className={cn(TILE, HUES.blue, PRESS)}>
          <LayoutGrid className="absolute right-[9%] top-[9%] size-[clamp(1.375rem,21cqw,2.5rem)]" aria-hidden />
          <span className={LABEL}>
            Photo
            <br /> booth
          </span>
        </Link>
        {woven(3, "ink", "tomato", "circle")}

        {!loading && !captures.length && !rolls.length ? <FirstPhoto href={camera} /> : null}

        {shelf.map((roll, index) => (
          <RollRow
            key={roll.id}
            roll={roll}
            index={index}
            count={counts[roll.id] ?? 0}
            cover={covers[roll.id]}
            active={roll.id === activeRollId}
            now={now}
          />
        ))}
        {shelf.length ? (
          <Band
            href="/rolls?tab=rolls"
            className={shelf.length % 2 ? "rail:h-full rail:px-6 rail:text-3xl" : "rail:col-span-6 rail:px-6"}
          >
            All rolls
          </Band>
        ) : null}

        {more.length ? (
          <>
            {Array.from({ length: MORE }, (_, index) => {
              const capture = more[index];
              // Two and a link fill a phone's row; five and a link fill a wide one.
              const className = index > 1 ? "hidden rail:block" : undefined;
              return capture ? (
                <PhotoTile
                  key={capture.id}
                  capture={capture}
                  href={place(capture)}
                  ground="ink"
                  shape="square"
                  className={className}
                />
              ) : (
                <ShapeTile
                  key={index}
                  ground={hueAt(index)}
                  fill={hueAt(index + 2)}
                  shape={index % 2 ? "corner" : "arch"}
                  className={className}
                />
              );
            })}
            <Link href="/rolls?tab=camera" className={cn(TILE, HUES.sun, PRESS)}>
              <ArrowRight className="absolute right-[9%] top-[9%] size-[clamp(1.5rem,23cqw,2.75rem)]" aria-hidden />
              <span className={LABEL}>
                All
                <br /> photos
              </span>
            </Link>
          </>
        ) : null}
      </div>

      <InstallBand />

      <footer className="px-4 py-5 text-sm text-ink-600">
        Built by{" "}
        <a
          href="https://andre-milan-aranas.vercel.app"
          className="inline-flex min-h-11 items-center font-semibold text-ink-900 underline underline-offset-4"
        >
          Andre Milan Arañas
        </a>
      </footer>

      <NewRollSheet open={newRollOpen} onOpenChange={setNewRollOpen} />
    </div>
  );
}

/** One letter of the name. The heading says it once, properly. */
function Letter({ hue, className, children }: { hue: Hue; className?: string; children: string }) {
  return (
    <span
      aria-hidden
      className={cn(TILE, HUES[hue], "select-none", className)}
    >
      <span className="absolute inset-0 grid place-items-center pb-[13%] text-[96cqw] font-extrabold leading-[0.7]">
        {children}
      </span>
    </span>
  );
}

function PhotoTile({
  capture,
  href,
  ground,
  shape,
  className,
}: {
  capture: Capture;
  href: string;
  ground: Hue;
  shape: Shape;
  className?: string;
}) {
  const url = useObjectUrl(capture.thumb);
  return (
    <Link
      href={href}
      aria-label={`Photo from ${relativeDay(capture.createdAt)}`}
      className={cn("group relative block aspect-square -outline-offset-4", HUES[ground], className)}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          decoding="async"
          className={cn(
            "animate-fade size-full object-cover transition-[border-radius] duration-300 ease-out group-hover:rounded-none",
            SHAPES[shape],
          )}
        />
      ) : null}
    </Link>
  );
}

/**
 * A roll as three tiles: its name, its latest photograph, how much is in it.
 * The photograph moves along one place each time, so the column never sets.
 */
function RollRow({
  roll,
  index,
  count,
  cover,
  active,
  now,
}: {
  roll: Roll;
  index: number;
  count: number;
  cover?: Blob;
  active: boolean;
  now: number;
}) {
  const developing = isDeveloping(roll, now);
  const url = useObjectUrl(developing ? null : (cover ?? null));
  const position = ["order-2", "order-1", "order-3"][index % 3];
  return (
    <Link
      href={`/rolls/${roll.id}`}
      aria-label={`${roll.title}, ${formatCount(count, "photo")}`}
      className={cn("col-span-3 grid grid-cols-3", PRESS)}
    >
      <span className={cn(TILE, "order-1", index === 0 ? "bg-paper-50 text-ink-900" : HUES[hueAt(index * 2 + 2)])}>
        <span className={cn(LABEL, "line-clamp-4 break-words")}>
          {roll.emoji ? `${roll.emoji} ` : null}
          {roll.title}
        </span>
      </span>
      <span className={cn("relative block aspect-square overflow-hidden @container", position, HUES[hueAt(index * 2 + 3)])}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" decoding="async" className={cn("size-full object-cover", SHAPES[COVER_SHAPE[roll.coverStyle]])} />
        ) : (
          <span className={LABEL}>{developing ? "Developing" : "Empty"}</span>
        )}
      </span>
      <span className={cn(TILE, "order-2", HUES[hueAt(index * 2)])}>
        <span className={LABEL}>
          {developing && roll.revealAt ? (
            `Ready ${formatTimeUntil(roll.revealAt, now)}`
          ) : (
            <>
              <span className="block text-[38cqw] leading-[0.9] tracking-[-0.07em]">{count}</span>
              {active ? "so far" : count === 1 ? "photo" : "photos"}
            </>
          )}
        </span>
      </span>
    </Link>
  );
}

function Band({ href, className, children }: { href: string; className?: string; children: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "col-span-3 flex min-h-16 items-center justify-between px-4 text-lg font-bold tracking-[-0.03em]",
        HUES.ink,
        PRESS,
        className,
      )}
    >
      {children}
      <ArrowRight className="size-6" aria-hidden />
    </Link>
  );
}

/**
 * The first thing most people read here, so it carries the promise and is the
 * way into the camera.
 */
function FirstPhoto({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className={cn("col-span-3 flex flex-col justify-center px-4 py-5 rail:col-span-6 rail:px-6", HUES.tomato, PRESS)}
    >
      <span className="text-[1.75rem] font-extrabold leading-none tracking-[-0.05em] rail:text-4xl">
        Take your first photo
      </span>
      <span className="mt-2 text-[0.9375rem] font-medium leading-snug">
        No account needed. Photos stay on this device until you share one.
      </span>
    </Link>
  );
}
