import { CloudOff } from "lucide-react";

/**
 * Offline notice.
 *
 * Worded as reassurance, not an error, because nothing is actually broken:
 * every camera, filter, booth, and gallery feature works with the radio off.
 * The only thing offline changes is whether sync has run yet.
 */
export function OfflineBanner() {
  return (
    <div
      role="status"
      className="flex shrink-0 items-center justify-center gap-2 bg-cocoa-900 px-4 pb-1.5 text-xs font-medium text-cream-50"
      style={{ paddingTop: "calc(var(--safe-top) + 0.375rem)" }}
    >
      <CloudOff className="size-3.5 shrink-0" aria-hidden />
      <span>Offline — the camera still works. Photos are saved on this device.</span>
    </div>
  );
}
