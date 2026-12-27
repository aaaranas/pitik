import Link from "next/link";
import { HUES, ShapeStrip, type Hue } from "@/components/ui/tiles";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";

/**
 * Page furniture.
 *
 * Every scrolling screen is built from these, so margins, the masthead rule and
 * section labels are decided once. A screen that hand-rolls its own heading is
 * how the sizes drifted apart in the first place.
 */

const WIDTHS = {
  /** Reading and settings. */
  narrow: "max-w-2xl",
  /** Collections: more columns as the window grows. */
  wide: "max-w-6xl",
} as const;

export function Page({
  width = "wide",
  className,
  children,
}: {
  width?: keyof typeof WIDTHS;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn("mx-auto min-h-full w-full px-4 pb-12 sm:px-6 lg:px-10", WIDTHS[width], className)}
      style={{ paddingTop: "calc(var(--safe-top) + 1.25rem)" }}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  intro,
  action,
}: {
  title: string;
  intro?: string;
  action?: React.ReactNode;
}) {
  return (
    <header>
      <div className="flex min-h-11 items-end justify-between gap-4">
        <h1 className="text-balance text-[2.5rem] font-extrabold leading-[0.92] tracking-[-0.06em] text-ink-900 min-[22.5rem]:text-5xl sm:text-6xl">
          {title}
        </h1>
        {action}
      </div>
      {intro ? (
        <p className="mt-2.5 max-w-prose text-[0.9375rem] leading-relaxed text-ink-600">{intro}</p>
      ) : null}
    </header>
  );
}

export function Section({
  label,
  action,
  hue,
  className,
  children,
}: {
  label: string;
  /** Sets the label on a band of colour, joined to the panel under it. */
  hue?: Hue;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("mt-8", className)}>
      <div className={cn("flex items-center gap-3", hue ? cn(HUES[hue], "px-4 py-3") : "mb-3 min-h-6")}>
        <h2 className={cn("flex-1 font-bold tracking-[-0.03em]", hue ? "text-xl" : "text-lg text-ink-900")}>{label}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** An empty shelf. Carries the promise of what will land there. */
export function EmptyState({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  /** The one thing to do next. */
  children?: React.ReactNode;
}) {
  return (
    <div className="mt-5 max-w-xl bg-paper-200">
      <ShapeStrip />
      <div className="px-5 pb-7 pt-6">
      <p className="text-balance text-3xl font-extrabold leading-none tracking-[-0.05em] text-ink-900">
        {title}
      </p>
      <p className="mt-3 max-w-md text-pretty text-[0.9375rem] leading-relaxed text-ink-600">
        {body}
      </p>
      {children ? <div className="mt-5 flex">{children}</div> : null}
      </div>
    </div>
  );
}

/**
 * A whole screen that has one thing to say: not found, offline, a jammed
 * screen, a share code.
 */
export function StatusPage({
  eyebrow,
  title,
  body,
  children,
}: {
  eyebrow?: React.ReactNode;
  title?: React.ReactNode;
  body?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="grid min-h-full grid-cols-[minmax(0,1fr)] place-items-center px-5 py-10">
      <div className="w-full max-w-sm">
        <ShapeStrip />
        {eyebrow ? <div className="mt-5">{eyebrow}</div> : null}
        {title ? (
          <h1 className="mt-5 text-balance text-4xl font-extrabold leading-[0.95] tracking-[-0.055em] text-ink-900">
            {title}
          </h1>
        ) : null}
        {body ? (
          <p className="mt-3 text-pretty text-[0.9375rem] leading-relaxed text-ink-600">{body}</p>
        ) : null}
        {children ? <div className="mt-7 flex flex-col gap-3">{children}</div> : null}
      </div>
    </div>
  );
}

/** A link that looks like a button. */
export function ButtonLink({
  href,
  variant,
  size,
  className,
  children,
}: {
  href: string;
  variant?: "primary" | "shutter" | "soft" | "outline" | "ghost";
  size?: "sm" | "md" | "lg";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={cn(buttonVariants({ variant, size }), className)}>
      {children}
    </Link>
  );
}
