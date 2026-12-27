"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { HUES, hueAt, SHAPES, type Shape } from "@/components/ui/tiles";
import { useMinute } from "@/hooks/use-now";
import { useObjectUrl } from "@/hooks/use-object-url";
import { isDeveloping, type CoverStyle, type Roll } from "@/lib/db/types";
import { cn, formatCount, formatTimeUntil, relativeDay } from "@/lib/utils";

/**
 * The shape a roll's photograph is cut to. The stored names are older than the
 * shapes, and stay because they are in people's databases and in sync.
 */
export const COVER_SHAPE: Record<CoverStyle, Shape> = {
  envelope: "square",
  contact: "circle",
  sleeve: "arch",
  polaroid: "corner",
};

/** A roll as a poster tile: its latest photograph, cut to shape, on a colour. */
export function RollCard({
  roll,
  index,
  count,
  cover,
}: {
  roll: Roll;
  /** Place in the grid, which decides the colour so neighbours never match. */
  index: number;
  count: number;
  cover?: Blob;
}) {
  const now = useMinute();
  const developing = isDeveloping(roll, now);
  const coverUrl = useObjectUrl(developing ? null : (cover ?? null));

  return (
    <Link
      href={`/rolls/${roll.id}`}
      className={cn("group block -outline-offset-4", HUES[hueAt(index)])}
      aria-label={`${roll.title}, ${formatCount(count, "photo")}`}
    >
      <article>
        <div className="grid aspect-square w-full place-items-center overflow-hidden">
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coverUrl}
              alt=""
              loading="lazy"
              decoding="async"
              className={cn(
                "col-start-1 row-start-1 aspect-square w-full object-cover",
                SHAPES[COVER_SHAPE[roll.coverStyle]],
              )}
            />
          ) : developing ? (
            <span className="text-center font-semibold">
              <Lock className="mx-auto mb-2 size-7" aria-hidden />
              Developing
            </span>
          ) : (
            <span className="font-semibold">Empty</span>
          )}
        </div>

        <div className="px-3 pb-3.5 pt-3">
          <h3 className="truncate text-lg font-bold leading-tight tracking-[-0.03em]">
            {roll.emoji ? <span className="mr-1.5">{roll.emoji}</span> : null}
            {roll.title}
          </h3>
          <p className="mt-0.5 text-[0.8125rem] tabular-nums">
            {developing && roll.revealAt
              ? `Ready ${formatTimeUntil(roll.revealAt, now)}`
              : `${formatCount(count, "photo")} · ${relativeDay(roll.updatedAt, now || undefined)}`}
          </p>
        </div>
      </article>
    </Link>
  );
}
