import type { Capture, Strip } from "@/lib/db/types";
import { motionExtension } from "@/lib/camera/motion";
import { extensionFor } from "@/lib/share";
import { slugify } from "@/lib/utils";
import type { ZipEntry } from "@/lib/zip";

/** Everything on a roll as named files, in the order it was shot. */
export function rollFiles(
  title: string,
  captures: Capture[],
  strips: Strip[],
): ZipEntry[] {
  const base = `pitik-${slugify(title)}`;
  const digits = Math.max(2, String(captures.length).length);
  const files: ZipEntry[] = [];

  captures.forEach((capture, index) => {
    const name = `${base}-${String(index + 1).padStart(digits, "0")}`;
    const modified = new Date(capture.createdAt);
    files.push({
      name: `${name}.${extensionFor(capture.blob)}`,
      blob: capture.blob,
      modified,
    });
    if (capture.motion) {
      const { blob, mimeType } = capture.motion;
      files.push({
        name: `${name}-burst.${motionExtension(mimeType)}`,
        blob,
        modified,
      });
    }
  });
  strips.forEach((strip, index) => {
    const name = `${base}-strip-${index + 1}`;
    const modified = new Date(strip.createdAt);
    files.push({
      name: `${name}.${extensionFor(strip.blob)}`,
      blob: strip.blob,
      modified,
    });
    if (strip.motion) {
      const { blob, mimeType } = strip.motion;
      files.push({
        name: `${name}-clip.${motionExtension(mimeType)}`,
        blob,
        modified,
      });
    }
  });
  return files;
}

/** What was written on the backs, as a text file, or null if nothing was. */
export function rollNotes(captures: Capture[]): Blob | null {
  const lines = captures.flatMap((capture, index) =>
    capture.note?.trim() ? [`${index + 1}. ${capture.note.trim()}`] : [],
  );
  return lines.length
    ? new Blob([`${lines.join("\n\n")}\n`], { type: "text/plain" })
    : null;
}
