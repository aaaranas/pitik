"use client";

import { Check, Download, Film, RotateCcw, Share2 } from "lucide-react";
import { ClipDialog } from "./clip-dialog";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Choice } from "@/components/ui/controls";
import { Section } from "@/components/ui/page";
import { useSession } from "@/components/providers/session-provider";
import { useToast } from "@/components/providers/toast-provider";
import { createStripPainter, exportStrip } from "@/lib/booth/compositor";
import {
  type BoothTemplate,
  CAPTION_FONT_IDS,
  type CaptionFontId,
  DEFAULT_STRIP_STYLE,
  PAPERS,
  paperBackgroundCss,
  PAPER_IDS,
  type PaperId,
  type StripStyle,
} from "@/lib/booth/types";
import type { MotionClip } from "@/lib/camera/motion";
import { frameClip } from "@/lib/camera/motion-speed";
import { addStrip, setStripMotion } from "@/lib/db/repo";
import { extensionFor, downloadBlob, shareFile } from "@/lib/share";
import { cn, slugify } from "@/lib/utils";

/**
 * Rendering each label in its own face is both the fix for lazy loading — it
 * puts every face in the DOM, which is what actually triggers the browser to
 * fetch it — and better UX, because you see what you are choosing.
 *
 * Keyed as a `Record` over `CaptionFontId`, the same device already
 * protecting `FONT_FALLBACKS` and `FONT_SCALE` in the compositor: it makes
 * the union's coverage a compile error, not just a compile error on each
 * listed id. A face added to `CAPTION_FONT_IDS` and forgotten here fails
 * `pnpm typecheck` instead of silently never appearing in the picker.
 */
const CAPTION_FACE_META: Record<CaptionFontId, { label: string; className: string }> = {
  display: { label: "Bold", className: "font-display font-extrabold" },
  sans: { label: "Sans", className: "font-sans" },
  mono: { label: "Mono", className: "font-mono" },
  serif: { label: "Serif", className: "font-serif" },
  hand: { label: "Hand", className: "font-hand text-base" },
  script: { label: "Script", className: "font-script text-base" },
};

/** Order comes from the canonical list, not from object key order. */
const CAPTION_FACES = CAPTION_FONT_IDS.map((id) => ({ id, ...CAPTION_FACE_META[id] }));

/** One attempt at making the clip. */
interface ClipJob {
  style: StripStyle;
  controller: AbortController;
  /** Settles once the frames have been read and may be released. */
  painted: Promise<void>;
  clip: Promise<MotionClip | null>;
}

/** Long enough that typing a caption does not start a clip per letter. */
const CLIP_SETTLE_MS = 600;

/**
 * Finish and keep the strip.
 *
 * The preview is the real compositor output, re-rendered whenever a control
 * changes — there is no separate "preview renderer" that could disagree with
 * what gets exported. Rendering is debounced and done at half scale so typing a
 * caption doesn't re-encode a print-resolution PNG on every keystroke.
 */
export function StripEditor({
  template,
  frames,
  marks,
  motion,
  onRetake,
}: {
  template: BoothTemplate;
  frames: ImageBitmap[];
  /** When each frame was taken, in ms from the start of the clip. */
  marks: number[];
  /** Clip of the whole shoot, when the device could record one. */
  motion?: MotionClip | null;
  onRetake: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { destinationFor } = useSession();

  const [style, setStyle] = useState<StripStyle>({
    ...DEFAULT_STRIP_STYLE,
    paper: template.defaultPaper,
  });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [clipOpen, setClipOpen] = useState(false);

  /** The clip inside its strip, once made, and the style it was made in. */
  const [framed, setFramed] = useState<{ style: StripStyle; clip: MotionClip | null } | null>(null);
  const jobRef = useRef<ClipJob | null>(null);

  const filename = useMemo(
    () => `pitik-${slugify(style.caption || template.name)}-strip.png`,
    [style.caption, template.name],
  );

  /** Starts putting the clip into this strip. Replaces any earlier attempt. */
  const startJob = useCallback((): ClipJob | null => {
    if (!motion) return null;
    jobRef.current?.controller.abort();
    const controller = new AbortController();
    const painter = createStripPainter({ template, frames, marks, style });
    const job: ClipJob = {
      style,
      controller,
      painted: painter.then(
        () => undefined,
        () => undefined,
      ),
      clip: painter
        .then((ready) => frameClip(motion, ready, { signal: controller.signal }))
        .catch(() => null),
    };
    jobRef.current = job;
    void job.clip.then((clip) => {
      if (!controller.signal.aborted) setFramed({ style, clip });
    });
    return job;
  }, [frames, marks, motion, style, template]);

  /**
   * Makes the clip in the background, again whenever the strip changes.
   *
   * It plays the shoot through, so it takes real seconds. Those are seconds the
   * user is already spending on paper and captions, and saving never waits for it.
   */
  useEffect(() => {
    const handle = window.setTimeout(startJob, CLIP_SETTLE_MS);
    return () => {
      window.clearTimeout(handle);
      jobRef.current?.controller.abort();
    };
  }, [startJob]);

  // ------------------------------------------------------------- preview

  const previewUrlRef = useRef<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const handle = window.setTimeout(async () => {
      try {
        const { blob } = await exportStrip({
          template,
          frames,
          style,
          // Half the export scale: plenty for an on-screen preview, and it
          // keeps caption typing responsive on a phone.
          scale: 1,
          format: "png",
        });
        if (cancelled) return;
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = URL.createObjectURL(blob);
        setPreviewUrl(previewUrlRef.current);
      } catch {
        // A failed preview leaves the last good one on screen; export has its
        // own error handling and is what actually matters.
      }
    }, 140);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [frames, style, template]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  // -------------------------------------------------------------- actions

  const buildFullSize = useCallback(
    () => exportStrip({ template, frames, style, scale: 2, format: "png" }),
    [frames, style, template],
  );

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const rollId = await destinationFor("booth");
      const composed = await buildFullSize();
      // The frames are released when this screen goes, so the clip has to have
      // read them first. The encoding itself carries on behind the next screen.
      const current = jobRef.current;
      const job = current?.style === style ? current : startJob();
      // Out of the ref, so leaving this screen does not stop it.
      jobRef.current = null;
      await job?.painted;

      const strip = await addStrip({
        rollId,
        templateId: template.id,
        blob: composed.blob,
        thumb: composed.thumb,
        width: composed.width,
        height: composed.height,
        captureIds: [],
        caption: style.caption || null,
        motion: motion ?? undefined,
      });
      void job?.clip
        .then((clip) => (clip ? setStripMotion(strip.id, clip) : undefined))
        // The plain recording is already saved with the strip.
        .catch(() => undefined);
      setSaved(true);
      toast("Strip saved.", { tone: "success" });
      router.push("/rolls?tab=booth");
    } catch (error) {
      toast("Couldn't save that strip.", {
        detail: error instanceof Error ? error.message : undefined,
        tone: "error",
      });
    } finally {
      setSaving(false);
    }
  }, [buildFullSize, destinationFor, motion, router, startJob, style, template.id, toast]);

  const share = useCallback(async () => {
    try {
      const { blob } = await buildFullSize();
      const outcome = await shareFile({ blob, filename, title: "A strip from Pitik" });
      if (outcome === "downloaded") toast("Saved to your downloads.", { tone: "success" });
      if (outcome === "failed") toast("Couldn't share that strip.", { tone: "error" });
    } catch {
      toast("Couldn't build that strip.", { tone: "error" });
    }
  }, [buildFullSize, filename, toast]);

  const download = useCallback(async () => {
    try {
      const { blob } = await buildFullSize();
      downloadBlob(blob, filename.replace(/\.\w+$/, `.${extensionFor(blob)}`));
      toast("Saved to your downloads.", { tone: "success" });
    } catch {
      toast("Couldn't build that strip.", { tone: "error" });
    }
  }, [buildFullSize, filename, toast]);

  const caption = template.caption;
  const framedNow = framed?.style === style ? framed : null;
  const live = useMemo(
    () => (motion ? { clip: motion, template, frames, marks, style } : null),
    [frames, marks, motion, style, template],
  );

  return (
    <div className="flex h-full flex-col bg-paper-50">
      <ClipDialog
        // Until the file is made the dialog draws the same thing live. If it could
        // not be made, the plain recording is what there is.
        clip={framedNow ? (framedNow.clip ?? motion ?? null) : null}
        live={framedNow ? null : live}
        title={style.caption || template.name}
        open={clipOpen}
        onOpenChange={setClipOpen}
      />
      <div
        className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 sm:px-6"
        style={{ paddingTop: "calc(var(--safe-top) + 1.25rem)" }}
      >
        <div className="mx-auto grid w-full max-w-md gap-x-12 wide:max-w-5xl wide:grid-cols-2">
          {/* Stays in view beside the controls, so every change is seen landing. */}
          <div className="flex items-center justify-center wide:sticky wide:top-0 wide:self-start">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Your finished photo strip"
                className="animate-pop print max-h-[46svh] w-auto max-w-[calc(100%-0.5rem)] wide:max-h-[calc(100svh-9rem)]"
              />
            ) : (
              <div className="print bg-paper-200 h-[46svh] w-40 animate-pulse" />
            )}
          </div>

          <div>
            <h1 className="mt-7 text-3xl font-bold leading-none tracking-[-0.04em] text-ink-900 wide:mt-0 wide:text-4xl">
              Your strip
            </h1>
            <p className="mt-2 text-[0.9375rem] text-ink-600">
              {frames.length === template.shots
                ? "All frames in. Finish it however you like."
                : `${frames.length} of ${template.shots} frames came out.`}
              {motion ? " A clip of the shoot is saved with it." : ""}
            </p>

            {caption ? (
              <Section label="Caption" className="mt-6">
                <input
                  aria-label="Caption"
                  value={style.caption}
                  maxLength={caption.maxLength}
                  placeholder={caption.placeholder || "Add a few words"}
                  onChange={(event) =>
                    setStyle((current) => ({ ...current, caption: event.target.value }))
                  }
                  className="field w-full"
                />
                <div
                  role="group"
                  aria-label="Lettering"
                  className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6 wide:grid-cols-3"
                >
                  {CAPTION_FACES.map((face) => (
                    <Choice
                      key={face.id}
                      selected={style.captionFont === face.id}
                      onClick={() => setStyle((current) => ({ ...current, captionFont: face.id }))}
                      className={face.className}
                    >
                      {face.label}
                    </Choice>
                  ))}
                </div>
              </Section>
            ) : null}

            <Section label="Paper" className="mt-6">
              {/* Wraps rather than scrolls: sixteen papers in a row would hide
                  most of the choice behind a swipe people don't know to make. */}
              <div className="grid grid-cols-8 gap-2">
                {PAPER_IDS.map((id) => (
                  <PaperSwatch
                    key={id}
                    id={id}
                    selected={style.paper === id}
                    onSelect={() => setStyle((current) => ({ ...current, paper: id }))}
                  />
                ))}
              </div>
            </Section>

            <Section label="Finish" className="mt-6">
              <div className="grid grid-cols-3 gap-2">
                <Choice
                  selected={style.showDate}
                  onClick={() => setStyle((c) => ({ ...c, showDate: !c.showDate }))}
                >
                  Date
                </Choice>
                <Choice
                  selected={style.rounded}
                  onClick={() => setStyle((c) => ({ ...c, rounded: !c.rounded }))}
                >
                  Rounded
                </Choice>
                <Choice
                  selected={style.keyline}
                  onClick={() => setStyle((c) => ({ ...c, keyline: !c.keyline }))}
                >
                  Keyline
                </Choice>
              </div>
            </Section>
          </div>
        </div>
      </div>

      <div
        className="shrink-0 border-t border-paper-300 bg-paper-50 px-4 pt-3"
        style={{ paddingBottom: "calc(var(--safe-bottom) + 0.75rem)" }}
      >
        <div className="mx-auto flex w-full max-w-md items-center gap-1 wide:max-w-5xl">
          <Button variant="ghost" size="icon" onClick={onRetake} aria-label="Take it again">
            <RotateCcw className="size-5" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => void download()} aria-label="Save to device">
            <Download className="size-5" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => void share()} aria-label="Share the strip">
            <Share2 className="size-5" />
          </Button>
          {/* Only rendered when there is a clip to hand over. A device that
              cannot record shows no control for recording. */}
          {motion ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setClipOpen(true)}
              aria-label="Watch the clip of this shoot"
              data-testid="clip-action"
            >
              <Film className="size-5" />
            </Button>
          ) : null}
          <Button
            variant="primary"
            size="lg"
            className="ml-2 flex-1 px-4"
            onClick={() => void save()}
            disabled={saving || saved}
          >
            {saved ? <Check className="size-5" aria-hidden /> : null}
            {saving ? "Saving…" : saved ? "Saved" : "Keep it"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PaperSwatch({
  id,
  selected,
  onSelect,
}: {
  id: PaperId;
  selected: boolean;
  onSelect: () => void;
}) {
  const paper = PAPERS[id];
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${paper.name} paper`}
      title={paper.name}
      className={cn(
        "aspect-square w-full rounded-pill border-[1.5px] transition",
        selected
          ? "border-paper-50 ring-2 ring-brand ring-offset-2 ring-offset-paper-50"
          : "border-edge-strong hover:border-ink-900",
      )}
      style={{ background: paperBackgroundCss(paper) }}
    />
  );
}
