"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Download, Share2, X } from "lucide-react";
import { useCallback } from "react";
import { LiveClip, type LiveClipSource } from "./live-clip";
import { useToast } from "@/components/providers/toast-provider";
import { useObjectUrl } from "@/hooks/use-object-url";
import { motionExtension } from "@/lib/camera/motion";
import { CLIP_HOLD_MS, CLIP_SPEED } from "@/lib/camera/motion-speed";
import type { MotionAttachment } from "@/lib/db/types";
import { downloadBlob, shareFile } from "@/lib/share";
import { slugify } from "@/lib/utils";

/**
 * Watching a booth clip.
 *
 * Storing something the user can only ever export is a dead end — you should be
 * able to see what you recorded without handing it to another app first. This
 * is the one place a clip is played, and it carries its own share and save
 * actions so the strip's controls stay about the strip.
 *
 * Not muted: sound is the point of recording the shoot rather than
 * photographing it. Autoplay with audio may be refused, which is why the
 * native controls are always present rather than a custom play button.
 *
 * Played fast, the way a mall photobooth replays your session — the dead air
 * during a countdown is not interesting, and the speed-up makes the whole thing
 * read as a highlight rather than as footage.
 *
 * A clip is the strip itself with the shoot playing in its frames, each one
 * freezing into its photograph as it was taken. That and the speed are baked into
 * the file, which then plays at 1x. Only a clip that could not be re-encoded gets it applied here, so what you
 * watch matches what you would share either way.
 */

function togglePlay(video: HTMLVideoElement): void {
  if (video.paused) void video.play().catch(() => undefined);
  else video.pause();
}

export function ClipDialog({
  clip,
  live,
  title,
  open,
  onOpenChange,
}: {
  clip: MotionAttachment | null;
  /** Drawn in place of a clip whose file is still being made. */
  live?: LiveClipSource | null;
  /** Used for the exported filename and the accessible label. */
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  // Only materialised while the dialog is open: a clip is megabytes, and an
  // object URL pins every one of them until it is revoked.
  const url = useObjectUrl(open && clip ? clip.blob : null);

  /**
   * Sets the speed as the element mounts.
   *
   * A callback ref rather than an effect: `playbackRate` is reset to 1 whenever
   * a new source loads, so it has to be re-applied to the actual element each
   * time rather than set once against a ref that may point somewhere else.
   */
  const playbackRate = CLIP_SPEED / (clip?.speed ?? 1);
  const applyPlaybackRate = useCallback(
    (node: HTMLVideoElement | null) => {
      if (!node) return;
      node.preservesPitch = true;
      node.playbackRate = playbackRate;
      node.addEventListener("loadedmetadata", () => {
        node.playbackRate = playbackRate;
      });
    },
    [playbackRate],
  );

  if (!clip && !live) return null;

  const filename = `pitik-${slugify(title)}-clip.${motionExtension(clip?.mimeType ?? "")}`;
  const seconds = clip
    ? clip.durationMs / 1000 / playbackRate
    : (live!.clip.durationMs / CLIP_SPEED + CLIP_HOLD_MS) / 1000;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink-900" />
        <Dialog.Content
          className="on-dark fixed inset-0 z-50 flex flex-col outline-none"
          aria-describedby={undefined}
        >
          <Dialog.Title className="sr-only">{`Clip from ${title}`}</Dialog.Title>

          <header
            className="flex shrink-0 items-center justify-between px-3"
            style={{ paddingTop: "calc(var(--safe-top) + 0.5rem)" }}
          >
            <Dialog.Close
              className="grid size-11 place-items-center rounded-pill text-paper-50 transition hover:bg-white/10"
              aria-label="Close"
            >
              <X className="size-5" />
            </Dialog.Close>
            <p className="text-[0.8125rem] text-ink-400">
              {Math.round(seconds)}s · the whole shoot
              at {CLIP_SPEED}x
            </p>
            <span className="size-11" aria-hidden />
          </header>

          <div className="flex min-h-0 flex-1 items-center justify-center px-3 py-4">
            {open && live ? (
              <LiveClip source={live} title={title} />
            ) : url && clip ? (
              <video
                ref={applyPlaybackRate}
                src={url}
                // Flipping the element flips its controls with it, so a clip the
                // re-encode never turned round is played by tapping it instead.
                controls={!clip.flip}
                style={clip.flip ? { transform: "scaleX(-1)" } : undefined}
                tabIndex={0}
                onClick={clip.flip ? (event) => togglePlay(event.currentTarget) : undefined}
                onKeyDown={
                  clip.flip
                    ? (event) => {
                        if (event.key !== " " && event.key !== "Enter") return;
                        event.preventDefault();
                        togglePlay(event.currentTarget);
                      }
                    : undefined
                }
                autoPlay
                loop
                playsInline
                data-testid="clip-video"
                aria-label={`Clip from ${title}, played at ${CLIP_SPEED}x`}
                className="max-h-full max-w-full rounded-frame bg-black"
              />
            ) : (
              <div className="size-16 animate-pulse rounded-pill bg-ink-800" />
            )}
          </div>

          <footer
            className="flex shrink-0 items-center justify-center gap-3 px-4"
            style={{ paddingBottom: "calc(var(--safe-bottom) + 1rem)" }}
          >
            <button
              type="button"
              disabled={!clip}
              onClick={async () => {
                if (!clip) return;
                const outcome = await shareFile({ blob: clip.blob, filename, title });
                if (outcome === "downloaded") toast("Clip saved.", { tone: "success" });
                if (outcome === "failed") toast("Couldn't share that clip.", { tone: "error" });
              }}
              className="squish flex h-12 items-center gap-2 rounded-pill bg-paper-50 px-6 text-sm font-semibold text-ink-900 disabled:bg-ink-600 disabled:text-paper-50"
            >
              <Share2 className="size-4" aria-hidden />
              {clip ? "Share clip" : "Making your clip…"}
            </button>
            <button
              type="button"
              disabled={!clip}
              onClick={() => {
                if (!clip) return;
                downloadBlob(clip.blob, filename);
                toast("Clip saved to your downloads.", { tone: "success" });
              }}
              aria-label="Save the clip to this device"
              className="grid size-12 place-items-center rounded-pill bg-ink-800 text-paper-50 transition hover:bg-ink-600 disabled:text-ink-400"
            >
              <Download className="size-5" />
            </button>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
