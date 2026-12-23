"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
}

/**
 * Folder tabs over a panel.
 *
 * Arrow keys move between tabs and only the current one is in the tab order,
 * which is what `role="tablist"` promises a keyboard or screen-reader user.
 * Pair with an element carrying `role="tabpanel"` and `id={`${idBase}-panel`}`.
 */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
  idBase,
  className,
}: {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  idBase: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const current = items.findIndex((item) => item.id === value);
    const last = items.length - 1;
    const next =
      event.key === "ArrowRight"
        ? current === last ? 0 : current + 1
        : event.key === "ArrowLeft"
          ? current <= 0 ? last : current - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    onChange(items[next].id);
    ref.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div
      ref={ref}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn("flex border-b-2 border-cocoa-900", className)}
    >
      {items.map(({ id, label: text, icon: Icon }) => {
        const selected = value === id;
        return (
          <button
            key={id}
            id={`${idBase}-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${idBase}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(id)}
            className={cn(
              "flex h-11 flex-1 items-center justify-center gap-1.5 px-2 font-display text-sm font-semibold transition-colors sm:flex-none sm:px-6",
              selected
                ? "bg-cocoa-900 text-cream-50"
                : "text-cocoa-600 hover:bg-cream-200 hover:text-cocoa-900",
            )}
          >
            {Icon ? <Icon className="size-4" aria-hidden /> : null}
            {text}
          </button>
        );
      })}
    </div>
  );
}
