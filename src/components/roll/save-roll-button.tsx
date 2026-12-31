"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { HUES } from "@/components/ui/tiles";
import type { Capture, Roll, Strip } from "@/lib/db/types";
import { rollFiles, rollNotes } from "@/lib/roll/save-roll";
import { downloadBlob, shareFiles } from "@/lib/share";
import { cn, slugify } from "@/lib/utils";
import { makeZip } from "@/lib/zip";

/**
 * Everything on a roll, out of the app at once.
 *
 * A phone gets its share sheet, because that is the way into the photo library. A
 * computer, or a phone that will not take that many at a time, gets one zip.
 */
export function SaveRollButton({
  roll,
  captures,
  strips,
}: {
  roll: Roll;
  captures: Capture[];
  strips: Strip[];
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const files = rollFiles(roll.title, captures, strips);
      if (window.matchMedia("(pointer: coarse)").matches) {
        const outcome = await shareFiles(files);
        if (outcome !== "failed") return;
      }
      const notes = rollNotes(captures);
      if (notes)
        files.push({ name: "notes.txt", blob: notes, modified: new Date() });
      const zip = await makeZip(files);
      if (downloadBlob(zip, `pitik-${slugify(roll.title)}.zip`) === "failed")
        throw new Error();
      toast("Saved to your downloads.", { tone: "success" });
    } catch {
      toast("Couldn't save the whole roll.", {
        detail: "You can still save photos one at a time.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void save()}
      disabled={busy}
      className={cn(
        "flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left text-lg font-bold tracking-[-0.03em] transition-[filter] hover:brightness-95 active:brightness-90",
        HUES.sun,
      )}
    >
      {busy ? "Gathering everything…" : "Save the whole roll"}
      <Download className="size-6" aria-hidden />
    </button>
  );
}
