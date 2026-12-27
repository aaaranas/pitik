"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { useMinute } from "@/hooks/use-now";
import { useObjectUrl } from "@/hooks/use-object-url";
import { isDeveloping, type CoverStyle, type Roll } from "@/lib/db/types";
import { cn, formatCount, formatTimeUntil, relativeDay } from "@/lib/utils";

/**
 * A roll: its latest photograph, and its name underneath.
 *
 * The cover a roll was given is the mount around that photograph, so two rolls
 * from the same evening can still be told apart before either title is read.
 */
const COVER_MOUNT: Record<CoverStyle, string> = {
  envelope: "",
  contact: "bg-ink-900 p-2",
  sleeve: "bg-brand p-2",
  // Instant film: a white card with the deep edge at the bottom.
  polaroid: "bg-paper-50 p-2 pb-7 ring-1 ring-inset ring-paper-300",
};

export function RollCard({
  roll,
  count,
  cover,
  active = false,
}: {
  roll: Roll;
  count: number;
  cover?: Blob;
  /** The roll the camera is currently filing into. */
  active?: boolean;
}) {
  const now = useMinute();
  const developing = isDeveloping(roll, now);
  const coverUrl = useObjectUrl(developing ? null : (cover ?? null));
  const mounted = roll.coverStyle !== "envelope";

  return (
    <Link
      href={`/rolls/${roll.id}`}
      className="squish group block rounded-card outline-offset-4"
      aria-label={`${roll.title}, ${formatCount(count, "photo")}`}
    >
      <article>
        <div
          className={cn(
            "flex aspect-square w-full overflow-hidden rounded-card",
            COVER_MOUNT[roll.coverStyle],
          )}
        >
          <div
            className={cn(
              "relative grid min-h-0 w-full place-items-center overflow-hidden bg-paper-200 text-ink-600",
              mounted && "rounded-frame",
            )}
          >
            {coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={coverUrl}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 size-full object-cover"
              />
            ) : developing ? (
              <span className="text-center text-sm font-medium">
                <Lock className="mx-auto mb-1.5 size-5" aria-hidden />
                Developing
              </span>
            ) : (
              <span className="text-sm font-medium">Empty</span>
            )}
          </div>
        </div>

        <div className="px-1 pt-2.5">
          <h3 className="truncate text-base font-semibold leading-tight tracking-[-0.015em] text-ink-900">
            {roll.emoji ? <span className="mr-1.5">{roll.emoji}</span> : null}
            {roll.title}
          </h3>
          <p className="meta mt-0.5">
            {developing && roll.revealAt
              ? `Ready ${formatTimeUntil(roll.revealAt, now)}`
              : `${formatCount(count, "photo")} · ${relativeDay(roll.updatedAt, now || undefined)}`}
          </p>
          {active ? <p className="mt-0.5 text-[0.8125rem] font-semibold text-brand">Still shooting</p> : null}
        </div>
      </article>
    </Link>
  );
}
