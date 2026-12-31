"use client";

import { PAPERS, paperBackgroundCss, type PaperId } from "@/lib/booth/types";
import { cn } from "@/lib/utils";

/** One paper to choose. */
export function PaperSwatch({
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
