"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { SyncProvider } from "@/components/providers/sync-provider";
import { useMounted, useOnline } from "@/hooks/use-online";
import { isImmersive } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { OfflineBanner } from "./offline-banner";
import { TabBar } from "./tab-bar";

/**
 * The outer shell.
 *
 * Owns two things nothing else should: the true viewport height, and whether
 * navigation is on screen. Immersive surfaces — the viewfinder, a running booth
 * sequence — take the whole display. Everywhere else navigation is a bar under
 * the thumb on a phone and a rail down the side where there is width for one.
 */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const immersive = isImmersive(usePathname());
  const online = useOnline();
  const mounted = useMounted();
  const offline = mounted && !online;

  useEffect(() => {
    // `100dvh` covers modern browsers, but iOS standalone still reports a
    // viewport that includes the home indicator area. Measuring once per resize
    // is cheap and keeps the shutter off the bottom edge everywhere.
    //
    // Not while pinch-zoomed: `visualViewport` shrinks with the zoom, and
    // following it would collapse the layout someone is trying to enlarge.
    const setHeight = () => {
      const viewport = window.visualViewport;
      if (viewport && viewport.scale > 1.01) return;
      document.documentElement.style.setProperty(
        "--app-height",
        `${viewport?.height ?? window.innerHeight}px`,
      );
    };
    setHeight();
    // Marks the point React has taken over. Read by the end-to-end suite, which
    // can otherwise click a server-rendered button before any handler exists.
    document.documentElement.dataset.hydrated = "true";
    window.addEventListener("resize", setHeight);
    window.visualViewport?.addEventListener("resize", setHeight);
    return () => {
      window.removeEventListener("resize", setHeight);
      window.visualViewport?.removeEventListener("resize", setHeight);
    };
  }, []);

  return (
    <div
      className="relative flex flex-col overflow-hidden bg-cream-50"
      style={{ height: "var(--app-height)" }}
    >
      <SyncProvider />
      {offline ? <OfflineBanner /> : null}
      <div
        className="flex min-h-0 flex-1 flex-col rail:flex-row"
        // The banner has already cleared the notch; without this every screen
        // beneath it would clear it a second time.
        style={offline ? ({ "--safe-top": "0px" } as React.CSSProperties) : undefined}
      >
        <main
          id="main"
          className={cn(
            "min-h-0 min-w-0 flex-1 overscroll-contain",
            immersive ? "overflow-hidden" : "overflow-y-auto",
          )}
        >
          {children}
        </main>
        {immersive ? null : <TabBar />}
      </div>
    </div>
  );
}
