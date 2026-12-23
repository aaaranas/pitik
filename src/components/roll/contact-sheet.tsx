"use client";

import { Heart, Users } from "lucide-react";
import { useObjectUrl } from "@/hooks/use-object-url";
import type { Capture } from "@/lib/db/types";
import { cn } from "@/lib/utils";

/**
 * The roll gallery, laid out like a proof sheet.
 *
 * Frames are numbered in shooting order and sit close together, each
 * with its number on an ink tag — the reading experience of a contact sheet,
 * where the sequence is part of the story. Only thumbnails are decoded here; full frames
 * load when a frame is opened.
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
      className="group relative aspect-square overflow-hidden rounded-frame border-2 border-cocoa-900 bg-cream-200"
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
          className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <span className="block size-full animate-pulse bg-cream-200" />
      )}

      {/* On its own ink rather than blended into the photograph: a blend mode
          is legible over some pictures and invisible over the rest. */}
      <span
        aria-hidden
        className="absolute left-0 top-0 bg-cocoa-900 px-1.5 py-0.5 font-mono text-[0.6875rem] leading-none tabular-nums text-cream-50"
      >
        {String(index + 1).padStart(2, "0")}
      </span>

      {capture.favorite ? (
        <Heart
          aria-hidden
          className="absolute bottom-1 right-1 size-5 fill-blush-base text-cocoa-900"
        />
      ) : null}

      {/* A frame with an author came from somebody else's device, via a shared
          roll. Worth marking: half the pleasure of a shared roll is seeing what
          the other person saw. */}
      {capture.authorId ? (
        <span
          aria-hidden
          className="absolute bottom-0 left-0 grid size-6 place-items-center bg-cocoa-900 text-cream-50"
        >
          <Users className="size-3.5" />
        </span>
      ) : null}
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
        "grid grid-cols-3 gap-1.5 sm:grid-cols-4 sm:gap-2 lg:grid-cols-6",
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
