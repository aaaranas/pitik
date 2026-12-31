"use client";

import { useEffect, useRef, useState } from "react";
import { updateCapture } from "@/lib/db/repo";
import type { Capture } from "@/lib/db/types";
import { getProfile, getFilter } from "@/lib/filters/registry";

const MAX_LENGTH = 180;
/** Written once the pen has stopped, rather than on every letter. */
const SETTLE_MS = 500;

/**
 * The back of a photograph, to write on.
 *
 * Kept with the photo on this device. It is never burned into the picture and never
 * sent with it, so it can say what it likes.
 */
export function PhotoBack({ capture }: { capture: Capture }) {
  const [draft, setDraft] = useState(capture.note ?? "");
  /** What has been written but not yet stored. */
  const pendingRef = useRef<string | null>(null);

  useEffect(() => {
    const flush = () => {
      const note = pendingRef.current;
      if (note === null) return;
      pendingRef.current = null;
      void updateCapture(capture.id, { note });
    };
    const handle = window.setTimeout(flush, SETTLE_MS);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.clearTimeout(handle);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [capture.id, draft]);

  useEffect(() => {
    // Turned over, or on to the next photo, before the pen settled.
    return () => {
      const note = pendingRef.current;
      pendingRef.current = null;
      if (note !== null) void updateCapture(capture.id, { note });
    };
  }, [capture.id]);

  return (
    <div
      className="animate-fade flex max-h-full w-[min(calc(100%-2rem),34rem)] flex-col bg-[#f8f6f0] p-5 text-ink-900 sm:p-7"
      style={{
        aspectRatio: Math.max(
          0.8,
          Math.min(1.5, capture.width / capture.height),
        ),
      }}
    >
      <textarea
        aria-label="Write on the back"
        value={draft}
        maxLength={MAX_LENGTH}
        placeholder="Who, where, what was so funny"
        onChange={(event) => {
          pendingRef.current = event.target.value;
          setDraft(event.target.value);
        }}
        style={{ outlineColor: "var(--color-brand)" }}
        className="min-h-0 w-full flex-1 resize-none bg-transparent font-hand text-[1.75rem] leading-[1.2] placeholder:text-ink-600 sm:text-4xl"
      />
      <p className="mt-3 text-sm text-ink-600">
        {new Date(capture.createdAt).toLocaleDateString(undefined, {
          day: "numeric",
          month: "long",
          year: "numeric",
        })}{" "}
        ·{" "}
        {getFilter(capture.filterId).name || getProfile(capture.profileId).name}
      </p>
    </div>
  );
}
