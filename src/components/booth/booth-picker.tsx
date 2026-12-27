"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { TemplateThumb } from "./template-thumb";
import { BOOTH_TEMPLATES, listTemplateCategories } from "@/lib/booth/templates";
import { Choice } from "@/components/ui/controls";
import { Page, PageHeader } from "@/components/ui/page";
import { formatCount } from "@/lib/utils";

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

      <ul className="mt-5 grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {templates.map((template) => (
            <li key={template.id}>
              <Link
                href={`/booth/run?template=${template.id}`}
                className="squish group flex h-full flex-col"
              >
                {/* Fixed-height stage so every layout is shown at a comparable
                    size and the cards line up regardless of proportion. The
                    drawing is capped below the stage's own height, so a tall
                    strip never touches the edge. */}
                <div className="card flex h-48 items-center justify-center px-4 transition-colors group-hover:bg-paper-300">
                  <TemplateThumb template={template} maxHeight={148} />
                </div>
                <div className="px-1 pt-3">
                  <p className="text-base font-bold leading-tight tracking-[-0.02em] text-ink-900">
                    {template.name}
                  </p>
                  <p className="meta mt-1">{formatCount(template.shots, "shot")}</p>
                  <p className="mt-1.5 text-sm leading-snug text-ink-600">
                    {template.description}
                  </p>
                </div>
              </Link>
            </li>
        ))}
      </ul>
    </Page>
  );
}
