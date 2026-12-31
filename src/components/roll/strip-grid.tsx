"use client";

import { Download, Film, Printer, Share2 } from "lucide-react";
import { useState } from "react";
import { ClipDialog } from "@/components/booth/clip-dialog";
import { useObjectUrl } from "@/hooks/use-object-url";
import type { Strip } from "@/lib/db/types";
import { makePrintSheet } from "@/lib/booth/print";
import { useToast } from "@/components/providers/toast-provider";
import { downloadBlob, extensionFor, shareFile } from "@/lib/share";
import { cn, relativeDay, slugify } from "@/lib/utils";

/**
 * Saved booth strips, with their clips.
 *
 * Shared by the booth shelf and by a roll's Strips tab so a strip offers the
 * same three things wherever it appears: save it, send it, watch the shoot.
 */
export function StripGrid({
  strips,
  title,
  className,
}: {
  strips: Strip[];
  /** Used for exported filenames when a strip has no caption. */
  title: string;
  className?: string;
}) {
  return (
    <div className={cn("grid grid-cols-2 items-start gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-5", className)}>
      {strips.map((strip) => (
        <StripTile key={strip.id} strip={strip} title={title} />
      ))}
    </div>
  );
}

function StripTile({ strip, title }: { strip: Strip; title: string }) {
  const url = useObjectUrl(strip.thumb);
  const [clipOpen, setClipOpen] = useState(false);
  const { toast } = useToast();
  const filename = `pitik-${slugify(strip.caption || title)}-strip.${extensionFor(strip.blob)}`;

  return (
    <figure className="group relative">
      <ClipDialog
        clip={strip.motion ?? null}
        title={strip.caption || title}
        open={clipOpen}
        onOpenChange={setClipOpen}
      />

      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={strip.caption ?? "Photo strip"}
          loading="lazy"
          className="print w-full"
        />
      ) : (
        <div className="print bg-paper-200 aspect-[1/3] w-full animate-pulse" />
      )}

      <figcaption className="mt-3">
        <span className="block truncate text-sm font-medium text-ink-900">
          {strip.caption || relativeDay(strip.createdAt)}
        </span>
        <span className="-ml-2.5 mt-0.5 flex flex-wrap">
          <TileAction label="Save this strip" onClick={() => {
              downloadBlob(strip.blob, filename);
              toast("Saved to your downloads.", { tone: "success" });
            }}>
            <Download className="size-[1.125rem]" />
          </TileAction>
          <TileAction
            label="Share this strip"
            onClick={async () => {
              const outcome = await shareFile({ blob: strip.blob, filename, title });
              if (outcome === "downloaded") toast("Saved to your downloads.", { tone: "success" });
              if (outcome === "failed") toast("Couldn't share that strip.", { tone: "error" });
            }}
          >
            <Share2 className="size-[1.125rem]" />
          </TileAction>
          <TileAction
            label="Print two copies on a 4 by 6 sheet"
            onClick={async () => {
              try {
                const outcome = await shareFile({
                  blob: await makePrintSheet(strip.blob),
                  filename: filename.replace(/\.\w+$/, "-4x6.jpg"),
                  title,
                });
                if (outcome === "downloaded") toast("Saved to your downloads.", { tone: "success" });
                if (outcome === "failed") toast("Couldn't share that sheet.", { tone: "error" });
              } catch {
                toast("Couldn't make that sheet.", { tone: "error" });
              }
            }}
          >
            <Printer className="size-[1.125rem]" />
          </TileAction>
          {/* A clip saved with the strip has to stay reachable, or it is data
              the user can never get back out. */}
          {strip.motion ? (
            <TileAction label="Watch the clip of this shoot" onClick={() => setClipOpen(true)}>
              <Film className="size-[1.125rem]" />
            </TileAction>
          ) : null}
        </span>
      </figcaption>
    </figure>
  );
}

function TileAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid size-10 place-items-center rounded-control text-ink-600 transition hover:bg-paper-200 hover:text-ink-900"
    >
      {children}
    </button>
  );
}
