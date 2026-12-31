"use client";

import { useEffect, useRef, useState } from "react";
import { PaperSwatch } from "./paper-swatch";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/page";
import { Sheet, SheetRoot } from "@/components/ui/sheet";
import { useSession } from "@/components/providers/session-provider";
import { createStripPainter, exportStrip } from "@/lib/booth/compositor";
import {
  type BoothTemplate,
  DEFAULT_STRIP_STYLE,
  PAPER_IDS,
  type PaperId,
} from "@/lib/booth/types";
import type { MotionClip } from "@/lib/camera/motion";
import { CLIP_HOLD_MS, CLIP_SPEED, frameClip } from "@/lib/camera/motion-speed";
import { addStrip, setStripMotion } from "@/lib/db/repo";
import type { Adjustments } from "@/lib/filters/types";

/**
 * Party mode: a booth nobody is running.
 *
 * Stood on a table, it shoots, keeps the strip, shows it for a moment and is ready
 * for the next group. Nothing asks a guest to choose, name or save anything, so
 * whoever is hosting decides the paper and the words once, at the start.
 */
export interface Party {
  paper: PaperId;
  caption: string;
}

/** Long enough to laugh at the strip and take a picture of it. */
const SHOW_SECONDS = 12;
/** The clip is made while the strip is up, so a long shoot may hold it longer. */
const SHOW_SECONDS_MAX = 25;

export function PartySheet({
  template,
  open,
  onOpenChange,
  onStart,
}: {
  template: BoothTemplate;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStart: (party: Party) => void;
}) {
  const [paper, setPaper] = useState<PaperId>(template.defaultPaper);
  const [caption, setCaption] = useState("");

  return (
    <SheetRoot open={open} onOpenChange={onOpenChange}>
      <Sheet
        title="Party mode"
        description="Stand this up on a table. It saves each strip and gets itself ready for the next group."
        footer={
          <Button
            variant="shutter"
            size="lg"
            className="w-full"
            onClick={() => onStart({ paper, caption: caption.trim() })}
          >
            Start the party
          </Button>
        }
      >
        {template.caption ? (
          <Section label="Words on every strip">
            <input
              aria-label="Words on every strip"
              value={caption}
              maxLength={template.caption.maxLength}
              placeholder={template.caption.placeholder || "Add a few words"}
              onChange={(event) => setCaption(event.target.value)}
              className="field w-full"
            />
          </Section>
        ) : null}
        <Section label="Paper" className="mt-5">
          <div className="grid grid-cols-8 gap-2">
            {PAPER_IDS.map((id) => (
              <PaperSwatch
                key={id}
                id={id}
                selected={paper === id}
                onSelect={() => setPaper(id)}
              />
            ))}
          </div>
        </Section>
      </Sheet>
    </SheetRoot>
  );
}

/** The strip a group just made. Saved as it appears, then gone for the next one. */
export function PartyStrip({
  template,
  party,
  frames,
  marks,
  motion,
  adjustments,
  onDone,
}: {
  template: BoothTemplate;
  party: Party;
  frames: ImageBitmap[];
  marks: number[];
  motion: MotionClip | null;
  adjustments: Adjustments;
  onDone: () => void;
}) {
  const { destinationFor } = useSession();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  /** One strip per group, however often this renders. */
  const savedRef = useRef(false);
  const clipRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (savedRef.current) return;
    savedRef.current = true;
    void (async () => {
      const style = {
        ...DEFAULT_STRIP_STYLE,
        paper: party.paper,
        caption: party.caption,
      };
      try {
        if (!frames.length) throw new Error("No frames came out.");
        // Read before anything else is awaited: the frames are let go with this screen.
        const painter = motion
          ? createStripPainter({
              template,
              frames,
              marks,
              style,
              adjustments,
            }).catch(() => null)
          : null;
        const composed = await exportStrip({
          template,
          frames,
          style,
          scale: 2,
          format: "png",
        });
        const strip = await addStrip({
          rollId: await destinationFor("booth"),
          templateId: template.id,
          blob: composed.blob,
          thumb: composed.thumb,
          width: composed.width,
          height: composed.height,
          captureIds: [],
          caption: party.caption || null,
          motion: motion ?? undefined,
        });
        const ready = await painter;
        if (motion && ready) {
          const controller = new AbortController();
          clipRef.current = controller;
          // Stopped when the next group starts, so it never competes with their shoot.
          // The plain recording is already with the strip.
          void frameClip(motion, ready, { signal: controller.signal })
            .then((clip) => (clip ? setStripMotion(strip.id, clip) : undefined))
            .catch(() => undefined)
            .finally(ready.dispose);
        }
        setUrl(URL.createObjectURL(composed.blob));
      } catch {
        setFailed(true);
      }
      const clipSeconds = motion
        ? Math.ceil((motion.durationMs / CLIP_SPEED + CLIP_HOLD_MS) / 1000) + 2
        : 0;
      setLeft(Math.min(SHOW_SECONDS_MAX, Math.max(SHOW_SECONDS, clipSeconds)));
    })();
  }, [adjustments, destinationFor, frames, marks, motion, party, template]);

  useEffect(() => () => clipRef.current?.abort(), []);
  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  useEffect(() => {
    if (left === null) return;
    const handle = window.setTimeout(
      () => (left <= 1 ? onDone() : setLeft(left - 1)),
      1000,
    );
    return () => window.clearTimeout(handle);
  }, [left, onDone]);

  return (
    <div
      className="on-dark flex h-full flex-col items-center gap-5 bg-ink-900 px-4"
      style={{
        paddingTop: "calc(var(--safe-top) + 1.25rem)",
        paddingBottom: "calc(var(--safe-bottom) + 1.25rem)",
      }}
    >
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt="The strip you just made"
            className="animate-pop max-h-full w-auto max-w-full object-contain"
          />
        ) : failed ? (
          <p
            role="alert"
            className="max-w-xs text-center text-2xl font-bold tracking-[-0.03em] text-paper-50"
          >
            That strip didn&rsquo;t save. Have another go.
          </p>
        ) : (
          <div className="size-16 animate-pulse rounded-pill bg-ink-800" />
        )}
      </div>
      {url ? (
        <p className="text-sm text-ink-400">Saved on this device</p>
      ) : null}
      <Button
        variant="shutter"
        size="lg"
        disabled={left === null}
        onClick={onDone}
      >
        Next group{left === null ? "" : ` · ${left}`}
      </Button>
    </div>
  );
}
