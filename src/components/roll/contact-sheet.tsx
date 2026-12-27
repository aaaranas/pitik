"use client";

import { Heart, Users } from "lucide-react";
import { useObjectUrl } from "@/hooks/use-object-url";
import type { Capture } from "@/lib/db/types";
import { cn } from "@/lib/utils";

/**
 * The roll gallery, laid out like a proof sheet.
 *
 * Rows are strips of 35mm: perforations along both edges, frame numbers printed
 * in the rebate, in shooting order — the reading experience of a contact sheet,
 * where the sequence is part of the story. Only thumbnails are decoded here;
 * full frames load when a frame is opened.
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
      className="film on-dark group block px-[3px] pb-[0.875rem] pt-[0.875rem] -outline-offset-2"
      aria-label={`Frame ${index + 1}${capture.favorite ? ", favourite" : ""}${
        capture.authorId ? ", added by someone else" : ""
      }`}
    >
      <span className="block aspect-square overflow-hidden rounded-[2px] bg-cocoa-800">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover transition-[filter] duration-200 group-hover:brightness-110"
          />
        ) : (
          <span className="block size-full animate-pulse bg-cocoa-800" />
        )}
      </span>

      {/* In the rebate, never over the photograph. */}
      <span aria-hidden className="flex h-5 items-center justify-between px-1 text-butter-base">
        <span className="font-mono text-[0.6875rem] leading-none tabular-nums">
          {String(index + 1).padStart(2, "0")}
        </span>
        <span className="flex items-center gap-1">
          {/* A frame with an author came from somebody else's device, via a
              shared roll. Worth marking: half the pleasure of a shared roll is
              seeing what the other person saw. */}
          {capture.authorId ? <Users className="size-3.5" /> : null}
          {capture.favorite ? <Heart className="size-3.5 fill-blush-base text-blush-base" /> : null}
        </span>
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
        "grid grid-cols-3 gap-y-2.5 sm:grid-cols-4 lg:grid-cols-6",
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
