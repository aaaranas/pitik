"use client";

import { Download, Share2, Shuffle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetRoot } from "@/components/ui/sheet";
import { useToast } from "@/components/providers/toast-provider";
import { useObjectUrl } from "@/hooks/use-object-url";
import type { Capture, Roll } from "@/lib/db/types";
import { makePoster } from "@/lib/roll/poster";
import { downloadBlob, shareFile } from "@/lib/share";
import { slugify } from "@/lib/utils";

/** The whole roll as one picture, to send or to print. */
export function PosterSheet({
  roll,
  captures,
  open,
  onOpenChange,
}: {
  roll: Roll;
  captures: Capture[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  const [variant, setVariant] = useState(0);
  const [poster, setPoster] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);
  const url = useObjectUrl(open ? poster : null);
  const photos = useMemo(() => captures.map((capture) => capture.blob), [captures]);
  const filename = `pitik-${slugify(roll.title)}-poster.jpg`;

  useEffect(() => {
    if (!open || !photos.length) return;
    let cancelled = false;
    void makePoster({ title: roll.title, createdAt: roll.createdAt, photos, variant }).then(
      (blob) => {
        if (cancelled) return;
        setPoster(blob);
        setFailed(false);
      },
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [open, photos, roll.createdAt, roll.title, variant]);

  return (
    <SheetRoot open={open} onOpenChange={onOpenChange}>
      <Sheet
        title="Your poster"
        description="The whole roll in one picture."
        footer={
          <div className="flex items-center gap-2">
            <Button
              variant="soft"
              size="lg"
              className="px-5"
              onClick={() => setVariant((current) => current + 1)}
            >
              <Shuffle className="size-4" aria-hidden />
              Shuffle
            </Button>
            <Button
              variant="primary"
              size="lg"
              className="flex-1"
              disabled={!poster}
              onClick={async () => {
                if (!poster) return;
                const outcome = await shareFile({ blob: poster, filename, title: roll.title });
                if (outcome === "downloaded") {
                  toast("Saved to your downloads.", { tone: "success" });
                }
                if (outcome === "failed") toast("Couldn't share that poster.", { tone: "error" });
              }}
            >
              <Share2 className="size-4" aria-hidden />
              Share
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={!poster}
              aria-label="Save the poster to this device"
              onClick={() => {
                if (!poster) return;
                downloadBlob(poster, filename);
                toast("Saved to your downloads.", { tone: "success" });
              }}
            >
              <Download className="size-5" />
            </Button>
          </div>
        }
      >
        {failed && !url ? (
          <p className="bg-alert-tint p-4 text-sm text-alert">
            That poster didn&rsquo;t come out. Try Shuffle.
          </p>
        ) : url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={`Poster of ${roll.title}`}
            className="mx-auto max-h-[56svh] w-auto max-w-full"
          />
        ) : (
          <div className="mx-auto aspect-[3/4] h-[50svh] max-w-full animate-pulse bg-paper-200" />
        )}
      </Sheet>
    </SheetRoot>
  );
}
