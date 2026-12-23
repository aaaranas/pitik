import Link from "next/link";
import { PitikMark } from "@/components/shell/wordmark";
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
        <h1 className="font-display text-[2rem] font-extrabold leading-none tracking-[-0.04em] text-cocoa-900 min-[22.5rem]:text-4xl sm:text-5xl">
          {title}
        </h1>
        {action}
      </div>
      <div className="rule-ink mt-3" aria-hidden />
      {intro ? (
        <p className="mt-3 max-w-prose text-[0.9375rem] leading-relaxed text-cocoa-600">{intro}</p>
      ) : null}
    </header>
  );
}

export function Section({
  label,
  action,
  className,
  children,
}: {
  label: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("mt-8", className)}>
      <div className="mb-3 flex min-h-6 items-center gap-3">
        <h2 className="blk">{label}</h2>
        <span className="rule-dot flex-1" aria-hidden />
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
    <div className="mt-6 rounded-slab border-2 border-dashed border-cocoa-900 px-6 py-12 text-center">
      <p className="text-balance font-display text-2xl font-extrabold leading-tight tracking-[-0.03em] text-cocoa-900">
        {title}
      </p>
      <p className="mx-auto mt-2 max-w-sm text-pretty text-[0.9375rem] leading-relaxed text-cocoa-600">
        {body}
      </p>
      {children ? <div className="mt-6 flex justify-center">{children}</div> : null}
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
    <div className="grid min-h-full grid-cols-[minmax(0,1fr)] place-items-center px-6 py-10 text-center">
      <div className="w-full max-w-sm">
        <PitikMark className="mx-auto size-14 text-cocoa-900" />
        {eyebrow ? <div className="mt-5">{eyebrow}</div> : null}
        {title ? (
          <h1 className="mt-5 text-balance font-display text-3xl font-extrabold leading-tight tracking-[-0.04em] text-cocoa-900">
            {title}
          </h1>
        ) : null}
        {body ? (
          <p className="mt-3 text-pretty text-[0.9375rem] leading-relaxed text-cocoa-600">{body}</p>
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
  variant?: "primary" | "soft" | "subtle" | "outline" | "ghost";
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
