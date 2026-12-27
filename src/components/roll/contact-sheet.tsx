"use client";

import { Heart, Users } from "lucide-react";
import { useObjectUrl } from "@/hooks/use-object-url";
import type { Capture } from "@/lib/db/types";
import { cn } from "@/lib/utils";

/**
 * The photographs in a roll, in shooting order.
 *
 * Nothing but the pictures: the grid is quiet so the evening reads as one
 * thing. Only thumbnails are decoded here; full frames load when one is opened.
 */

function Frame({
  capture,
  index,
  onOpen,
}: {
  capture: Capture;
  index: number;
  onOpen: () => void;
}) {
  const url = useObjectUrl(capture.thumb);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative block aspect-square overflow-hidden rounded-frame bg-paper-200"
      aria-label={`Frame ${index + 1}${capture.favorite ? ", favourite" : ""}${
        capture.authorId ? ", added by someone else" : ""
      }`}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      ) : (
        <span className="block size-full animate-pulse bg-paper-300" />
      )}

      {/* A frame with an author came from somebody else's device, via a shared
          roll. Worth marking: half the pleasure of a shared roll is seeing what
          the other person saw. */}
      <span
        aria-hidden
        className="absolute bottom-1.5 right-1.5 flex items-center gap-1 text-paper-50 [filter:drop-shadow(0_1px_2px_rgb(0_0_0/0.65))]"
      >
        {capture.authorId ? <Users className="size-4" /> : null}
        {capture.favorite ? <Heart className="size-4 fill-current" /> : null}
      </span>
    </button>
  );
}

export function ContactSheet({
  captures,
  onOpen,
  className,
}: {
  captures: Capture[];
  onOpen: (index: number) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6",
        className,
      )}
    >
      {captures.map((capture, index) => (
        <Frame
          key={capture.id}
          capture={capture}
          index={index}
          onOpen={() => onOpen(index)}
        />
      ))}
    </div>
  );
}
