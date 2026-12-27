"use client";

import { Camera, House, Images, LayoutGrid, Settings2 } from "lucide-react";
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
  { href: "/", label: "Home", icon: House, match: (p: string) => p === "/" },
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
      className="shrink-0 bg-paper-50 rail:order-first rail:flex rail:flex-col rail:overflow-y-auto rail:border-r rail:border-paper-300"
      style={{
        paddingBottom: "var(--safe-bottom)",
        paddingLeft: "env(safe-area-inset-left, 0px)",
      }}
    >
      <PitikMark className="mx-auto mb-2 mt-5 hidden size-10 text-brand rail:tall:block" />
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
                  "flex h-[4.25rem] flex-col items-center justify-center gap-1.5 transition-colors rail:h-[3.75rem] rail:rounded-control",
                  camera
                    ? "group rail:h-[4.5rem]"
                    : active
                      ? "text-ink-900 rail:bg-paper-200"
                      : "text-ink-600 hover:text-ink-900 rail:hover:bg-paper-100",
                )}
              >
                {camera ? (
                  // A shutter, not a tab: it does the thing the app is for.
                  <>
                    <span aria-hidden className="shutter-dot size-12" />
                    <span className="sr-only">{tab.label}</span>
                  </>
                ) : (
                  <>
                    <Icon className="size-6" aria-hidden strokeWidth={active ? 2.4 : 1.8} />
                    <span className={cn("text-[0.6875rem] leading-none", active ? "font-bold" : "font-medium")}>
                      {tab.label}
                    </span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
