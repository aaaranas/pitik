"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetRoot } from "@/components/ui/sheet";
import { HUES } from "@/components/ui/tiles";
import { useSettings } from "@/hooks/use-store";
import { type InstallHint, readInstallHint } from "@/lib/platform";
import { cn } from "@/lib/utils";

/**
 * How to put Pitik on an iPhone's Home Screen. Nothing is shown anywhere else,
 * or once it is installed.
 */
function useInstallHint(): InstallHint {
  return useSyncExternalStore(
    () => () => {},
    readInstallHint,
    () => null,
  );
}

const WHY = "Safari can clear your photos if you don't visit for a week. The app keeps them safer.";

/** On the home screen, until it is done or waved away. */
export function InstallBand() {
  const hint = useInstallHint();
  const { settings, update } = useSettings();
  const [open, setOpen] = useState(false);
  if (!hint || !settings || settings.installTipDismissed) return null;

  return (
    <section className={cn("px-4 py-5 rail:px-6", HUES.leaf)} aria-label="Install Pitik">
      <h2 className="text-2xl font-extrabold leading-none tracking-[-0.05em]">
        Keep Pitik on your Home Screen
      </h2>
      <p className="mt-2 max-w-prose text-[0.9375rem] font-medium leading-snug">{WHY}</p>
      <div className="mt-4 flex gap-2">
        <Button variant="soft" onClick={() => setOpen(true)}>
          Show me how
        </Button>
        <button
          type="button"
          onClick={() => void update({ installTipDismissed: true })}
          className="min-h-11 rounded-pill px-4 text-sm font-semibold underline underline-offset-4"
        >
          Not now
        </button>
      </div>
      <InstallSheet hint={hint} open={open} onOpenChange={setOpen} />
    </section>
  );
}

/** In Settings, where it stays findable after the band has gone. */
export function InstallRow() {
  const hint = useInstallHint();
  const [open, setOpen] = useState(false);
  if (!hint) return null;

  return (
    <div className="px-4 py-3.5">
      <p className="text-[0.9375rem] font-medium text-ink-900">Home Screen</p>
      <p className="mt-1 text-sm leading-snug text-ink-600">{WHY}</p>
      <Button variant="outline" className="mt-3" onClick={() => setOpen(true)}>
        Show me how
      </Button>
      <InstallSheet hint={hint} open={open} onOpenChange={setOpen} />
    </div>
  );
}

const STEPS: Record<Exclude<InstallHint, null>, string[]> = {
  "share-menu": [
    "Tap Share, the square with an arrow pointing up. If you can't see it, tap the three dots by the address first.",
    "Swipe up on the menu. If there is a View More button, tap it.",
    "Tap Add to Home Screen, then Add.",
  ],
  "wrong-browser": [
    "You're inside another app, which can't install it. Copy this page's address and open it in Safari.",
    "In Safari, tap Share, the square with an arrow pointing up.",
    "Swipe up on the menu, tap Add to Home Screen, then Add.",
  ],
};

function InstallSheet({
  hint,
  open,
  onOpenChange,
}: {
  hint: Exclude<InstallHint, null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <SheetRoot open={open} onOpenChange={onOpenChange}>
      <Sheet
        title="Add to Home Screen"
        description="Photos you've already taken here stay in the browser, so do this before you shoot."
      >
        <ol className="mt-2">
          {STEPS[hint].map((step, index) => (
            <li key={step} className="flex items-center gap-4 py-3">
              <span
                aria-hidden
                className={cn(
                  "grid size-12 shrink-0 place-items-center text-xl font-extrabold",
                  [HUES.sun, HUES.pink, HUES.blue][index],
                )}
              >
                {index + 1}
              </span>
              <span className="text-[0.9375rem] leading-snug text-ink-900">{step}</span>
            </li>
          ))}
        </ol>
      </Sheet>
    </SheetRoot>
  );
}
