"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Download, Film, Heart, PenLine, Share2, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PhotoBack } from "./photo-back";
import { useToast } from "@/components/providers/toast-provider";
import { Modal, SheetRoot } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useObjectUrl } from "@/hooks/use-object-url";
import { motionExtension } from "@/lib/camera/motion";
import { deleteCapture, toggleFavorite } from "@/lib/db/repo";
import type { Capture } from "@/lib/db/types";
import { getFilter, getProfile } from "@/lib/filters/registry";
import { downloadBlob, extensionFor, shareFile } from "@/lib/share";
import { cn, slugify } from "@/lib/utils";

/** How far a finger travels before it counts as turning the page. */
const SWIPE_PX = 48;

/**
 * Full-frame viewer.
 *
 * The photo gets everything the controls do not: they sit above and below it on
 * solid ink rather than floating over it, so nothing you took is ever covered.
 * Arrows, arrow keys and a swipe move through the roll without closing, because looking back through an evening is a sequence,
 * not a series of separate openings.
 */
export function CaptureViewer({
  captures,
  index,
  rollTitle,
  onClose,
  onIndexChange,
}: {
  captures: Capture[];
  index: number | null;
  rollTitle: string;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}) {
  const { toast } = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const capture = index === null ? null : (captures[index] ?? null);
  const url = useObjectUrl(capture?.blob ?? null);
  /** Which photo is showing something other than its front, by id, so moving on resets it. */
  const [side, setSide] = useState<{ id: string; show: "back" | "burst" } | null>(null);
  const showing = capture && side?.id === capture.id ? side.show : "front";
  const burst = showing === "burst" ? (capture?.motion ?? null) : null;
  const burstUrl = useObjectUrl(burst?.blob ?? null);
  /** Where a one-finger drag began, or null once a second finger lands. */
  const swipeFrom = useRef<{ x: number; y: number } | null>(null);

  const move = useCallback(
    (delta: number) => {
      if (index === null) return;
      const next = index + delta;
      if (next < 0 || next >= captures.length) return;
      onIndexChange(next);
    },
    [captures.length, index, onIndexChange],
  );

  useEffect(() => {
    if (index === null) return;
    const onKey = (event: KeyboardEvent) => {
      // Moving the cursor along a note is not turning to the next photo.
      if (event.target instanceof HTMLTextAreaElement) return;
      if (event.key === "ArrowRight") move(1);
      if (event.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, move]);

  if (!capture) return null;

  const name = `pitik-${slugify(rollTitle)}-${index! + 1}`;
  /** What Share and Save hand over: whichever is on screen, and never the note. */
  const file = burst
    ? { blob: burst.blob, filename: `${name}-burst.${motionExtension(burst.mimeType)}` }
    : { blob: capture.blob, filename: `${name}.${extensionFor(capture.blob)}` };
  const toggle = (show: "back" | "burst") =>
    setSide(showing === show ? null : { id: capture.id, show });

  const onShare = async () => {
    const outcome = await shareFile({
      ...file,
      title: rollTitle,
    });
    if (outcome === "downloaded") toast("Saved to your downloads.", { tone: "success" });
    if (outcome === "failed") toast("Couldn't share that photo.", { tone: "error" });
  };

  return (
    <Dialog.Root open={index !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink-900" />
        <Dialog.Content
          className="on-dark fixed inset-0 z-50 flex flex-col outline-none"
          aria-describedby={undefined}
        >
          <Dialog.Title className="sr-only">
            Frame {index! + 1} of {captures.length} from {rollTitle}
          </Dialog.Title>

          <div
            className="relative flex min-h-0 flex-1 touch-pinch-zoom items-center justify-center"
            onPointerDown={(event) => {
              // On the back, a sideways drag is selecting words.
              swipeFrom.current =
                event.isPrimary && showing !== "back"
                  ? { x: event.clientX, y: event.clientY }
                  : null;
            }}
            onPointerCancel={() => {
              swipeFrom.current = null;
            }}
            onPointerUp={(event) => {
              const from = swipeFrom.current;
              swipeFrom.current = null;
              if (!from || event.pointerType === "mouse") return;
              const dx = event.clientX - from.x;
              // Clearly sideways, so a wobbly tap or a downward drag stays put.
              if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(event.clientY - from.y) * 2) {
                return;
              }
              move(dx < 0 ? 1 : -1);
            }}
          >
            {showing === "back" ? (
              <PhotoBack key={capture.id} capture={capture} />
            ) : burstUrl ? (
              <video
                key={burstUrl}
                src={burstUrl}
                autoPlay
                loop
                muted
                playsInline
                data-testid="burst-video"
                aria-label={`Burst from frame ${index! + 1}`}
                className="max-h-full max-w-full object-contain"
              />
            ) : url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={url}
                alt={`Frame ${index! + 1} from ${rollTitle}`}
                className="animate-fade max-h-full max-w-full object-contain"
              />
            ) : (
              <div className="size-16 animate-pulse rounded-pill bg-ink-800" />
            )}

            {index! > 0 ? (
              <NavArrow side="left" onClick={() => move(-1)} />
            ) : null}
            {index! < captures.length - 1 ? (
              <NavArrow side="right" onClick={() => move(1)} />
            ) : null}
          </div>

          <header
            className="order-first flex shrink-0 items-center justify-between px-3 pb-2"
            style={{ paddingTop: "calc(var(--safe-top) + 0.5rem)" }}
          >
            <Dialog.Close
              className="grid size-11 place-items-center rounded-pill text-paper-50 transition hover:bg-ink-800"
              aria-label="Close"
            >
              <X className="size-5" />
            </Dialog.Close>
            <p className="min-w-0 truncate text-center text-[0.8125rem] text-ink-400">
              {capture.authorId ? "Shared · " : ""}
              {getProfile(capture.profileId).name} · {getFilter(capture.filterId).name}
            </p>
            <span
              aria-hidden
              className="min-w-11 text-right text-[0.8125rem] tabular-nums text-paper-50"
            >
              {index! + 1}/{captures.length}
            </span>
          </header>

          <footer
            className="flex shrink-0 items-center justify-center gap-1 px-2 pt-2 sm:gap-3"
            style={{ paddingBottom: "calc(var(--safe-bottom) + 0.75rem)" }}
          >
            <ViewerAction
              label={capture.favorite ? "Remove from favourites" : "Add to favourites"}
              onClick={() => void toggleFavorite(capture.id)}
            >
              <Heart
                className={cn(
                  "size-5",
                  capture.favorite && "fill-alert-soft text-alert-soft",
                )}
              />
            </ViewerAction>

            {capture.motion ? (
              <ViewerAction
                label="Play the burst"
                pressed={showing === "burst"}
                onClick={() => toggle("burst")}
              >
                <Film className="size-5" />
              </ViewerAction>
            ) : null}

            <ViewerAction
              label={capture.note ? "Read the back" : "Write on the back"}
              pressed={showing === "back"}
              onClick={() => toggle("back")}
            >
              <PenLine className="size-5" />
            </ViewerAction>

            <ViewerAction label="Share" onClick={() => void onShare()}>
              <Share2 className="size-5" />
            </ViewerAction>

            <ViewerAction
              label="Save to device"
              onClick={() => {
                downloadBlob(file.blob, file.filename);
                toast("Saved to your downloads.", { tone: "success" });
              }}
            >
              <Download className="size-5" />
            </ViewerAction>

            <ViewerAction label="Delete" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-5" />
            </ViewerAction>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>

      <SheetRoot open={confirmDelete} onOpenChange={setConfirmDelete}>
        <Modal
          title="Delete this photo?"
          description="It will be removed from this device. This can't be undone."
          footer={
            <>
              <Button variant="outline" className="flex-1" onClick={() => setConfirmDelete(false)}>
                Keep it
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                onClick={async () => {
                  await deleteCapture(capture.id);
                  setConfirmDelete(false);
                  // Step back rather than closing: you were mid-way through
                  // looking at the roll and should stay there.
                  if (captures.length <= 1) onClose();
                  else onIndexChange(Math.max(0, index! - 1));
                }}
              >
                Delete
              </Button>
            </>
          }
        />
      </SheetRoot>
    </Dialog.Root>
  );
}

function NavArrow({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "Previous photo" : "Next photo"}
      className={cn(
        "absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-pill bg-ink-900 text-paper-50 transition hover:bg-ink-800",
        side === "left" ? "left-2" : "right-2",
      )}
    >
      <Icon className="size-5" />
    </button>
  );
}

function ViewerAction({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      className="grid size-12 place-items-center rounded-pill text-paper-50 transition hover:bg-ink-800 aria-pressed:bg-paper-50 aria-pressed:text-ink-900 sm:size-14"
    >
      {children}
    </button>
  );
}
