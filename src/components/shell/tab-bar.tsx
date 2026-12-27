"use client";

import { Aperture, Camera, Images, LayoutGrid, Settings2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/providers/session-provider";
import { cn } from "@/lib/utils";
import { PitikMark } from "./wordmark";

/**
 * Navigation.
 *
 * Five entries so the camera sits dead centre, under either thumb. It is
 * weighted differently from the rest because it is the reason the app is open:
 * it reads as an action, not a place. With the width for it the same list
 * stands on its end as a rail, where a bar across a wide window would be a long way from
 * everything.
 */
const TABS = [
  { href: "/", label: "Home", icon: Aperture, match: (p: string) => p === "/" },
  { href: "/booth", label: "Booth", icon: LayoutGrid, match: (p: string) => p.startsWith("/booth") },
  { href: "/camera", label: "Camera", icon: Camera, match: (p: string) => p.startsWith("/camera") },
  { href: "/rolls", label: "Photos", icon: Images, match: (p: string) => p.startsWith("/rolls") },
  { href: "/settings", label: "Settings", icon: Settings2, match: (p: string) => p.startsWith("/settings") },
] as const;

export function TabBar() {
  const pathname = usePathname();
  const { activeRollId } = useSession();

  return (
    <nav
      aria-label="Main"
      className="shrink-0 border-t-[3px] border-cocoa-900 bg-cream-50 rail:order-first rail:flex rail:flex-col rail:overflow-y-auto rail:border-r-[3px] rail:border-t-0"
      style={{
        paddingBottom: "var(--safe-bottom)",
        paddingLeft: "env(safe-area-inset-left, 0px)",
      }}
    >
      <PitikMark className="mx-auto mb-2 mt-5 hidden size-9 text-cocoa-900 rail:tall:block" />
      <ul className="mx-auto flex max-w-md items-stretch px-1 rail:mx-0 rail:w-24 rail:flex-col rail:gap-1 rail:p-2">
        {TABS.map((tab) => {
          const active = tab.match(pathname);
          const camera = tab.href === "/camera";
          const Icon = tab.icon;
          // Keep shooting into the roll you're already on rather than starting
          // a new one every time the tab is tapped.
          const href = camera && activeRollId ? `/camera?roll=${activeRollId}` : tab.href;
          return (
            <li key={tab.href} className="flex-1 rail:flex-none">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 transition-colors rail:rounded-slab",
                  camera
                    ? "group -mt-6 h-[5.5rem] justify-end pb-3.5 text-cocoa-900 rail:mt-0"
                    : active
                      ? "text-sky-deep rail:bg-sky-tint"
                      : "text-cocoa-600 hover:text-cocoa-900 rail:hover:bg-cream-200",
                )}
              >
                {camera ? (
                  // The same release as the one on the camera, so the way in
                  // already looks like the thing it opens.
                  <span className="release-ring grid size-14 place-items-center rounded-full">
                    <span className="release-cap grid size-[2.625rem] place-items-center rounded-full">
                      <Icon className="size-5" aria-hidden strokeWidth={2.2} />
                    </span>
                  </span>
                ) : (
                  <Icon className="size-5" aria-hidden strokeWidth={active ? 2.3 : 1.9} />
                )}
                <span className={cn("text-[0.6875rem] leading-none", active || camera ? "font-bold" : "font-medium")}>
                  {tab.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
