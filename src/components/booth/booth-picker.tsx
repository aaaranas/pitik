"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { TemplateThumb } from "./template-thumb";
import { BOOTH_TEMPLATES, listTemplateCategories } from "@/lib/booth/templates";
import { Choice } from "@/components/ui/controls";
import { Page, PageHeader } from "@/components/ui/page";
import { HUES, hueAt } from "@/components/ui/tiles";
import { useMinute } from "@/hooks/use-now";
import { useObjectUrls } from "@/hooks/use-object-url";
import { useRecentCaptures, useRolls } from "@/hooks/use-store";
import { isDeveloping } from "@/lib/db/types";
import { cn, formatCount } from "@/lib/utils";

/** Dropped on the tile, not set in it. */
const TILTS = ["-rotate-6", "rotate-[5deg]", "rotate-[7deg]", "-rotate-[4deg]", "-rotate-[7deg]", "rotate-6"];

/**
 * Choose a booth.
 *
 * Templates are shown as objects, at their true proportions, grouped by the
 * occasion you'd reach for them. The number of shots is stated up front because
 * that's the one thing that changes what the next two minutes look like.
 */
export function BoothPicker() {
  const categories = useMemo(() => ["All", ...listTemplateCategories()], []);
  const [category, setCategory] = useState("All");

  // The layouts are shown with your own pictures in them, once there are some.
  const { data: rolls, loading } = useRolls();
  const { data: recent } = useRecentCaptures(12);
  const now = useMinute();
  const hidden = new Set(rolls.filter((roll) => isDeveloping(roll, now)).map((roll) => roll.id));
  const thumbs = loading
    ? []
    : recent.filter((capture) => !hidden.has(capture.rollId)).slice(0, 6).map((capture) => capture.thumb);
  const photos = useObjectUrls(thumbs);

  const templates =
    category === "All"
      ? BOOTH_TEMPLATES
      : BOOTH_TEMPLATES.filter((template) => template.category === category);

  return (
    <Page>
      <PageHeader
        title="Choose a booth"
        intro="Pick a layout, line everyone up, and let it count you in. The strip prints itself when the last shot lands."
      />

      <div
        role="group"
        aria-label="Booth categories"
        className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {categories.map((name) => (
          <Choice key={name} selected={category === name} onClick={() => setCategory(name)}>
            {name}
          </Choice>
        ))}
      </div>

      <ul className="-mx-4 mt-5 grid grid-cols-2 sm:mx-0 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {templates.map((template) => {
          // From the full set, so filtering doesn't repaint anything.
          const index = BOOTH_TEMPLATES.indexOf(template);
          return (
            <li key={template.id}>
              <Link
                href={`/booth/run?template=${template.id}`}
                className={cn("group flex h-full flex-col -outline-offset-4", HUES[hueAt(index)])}
              >
                {/* A fixed-height stage, so every layout is shown at a
                    comparable size whatever its proportion. */}
                <div className="flex h-48 items-center justify-center px-7">
                  <TemplateThumb
                    template={template}
                    maxHeight={138}
                    photos={photos}
                    offset={index}
                    className={cn(
                      "transition-transform duration-300 ease-out group-hover:rotate-0 group-hover:scale-105",
                      TILTS[index % TILTS.length],
                    )}
                  />
                </div>
                <div className="mt-auto px-3.5 pb-4">
                  <p className="text-lg font-bold leading-tight tracking-[-0.03em]">{template.name}</p>
                  <p className="text-[0.8125rem] font-medium">{formatCount(template.shots, "shot")}</p>
                  <p className="mt-1.5 hidden text-sm leading-snug sm:block">{template.description}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
