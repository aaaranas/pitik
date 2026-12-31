/**
 * Installing on an iPhone.
 *
 * Every other platform offers it. Safari says nothing, and hides it in a menu,
 * so the app has to explain. It matters more there too: Safari clears what a site
 * has stored after about a week without a visit, and that is where photos live.
 */

export type InstallHint =
  /** Already installed, or on something that offers to install by itself. */
  | null
  /** In a browser that can do it, from the Share menu. */
  | "share-menu"
  /** Inside another app's browser, which cannot. */
  | "wrong-browser";

export interface PlatformProbe {
  userAgent: string;
  /** An iPad says it is a Mac. A Mac has no touch screen. */
  maxTouchPoints: number;
  installed: boolean;
}

export function installHintFor(probe: PlatformProbe): InstallHint {
  const { userAgent } = probe;
  const isIOS =
    /iPhone|iPad|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && probe.maxTouchPoints > 1);
  if (!isIOS || probe.installed) return null;
  // Every real browser on iOS calls itself Safari. Most apps' built-in ones
  // either do not, or add their own name.
  const inApp =
    /FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|TikTok|musical_ly|Snapchat|Twitter/i.test(
      userAgent,
    ) || !/Safari\//.test(userAgent);
  return inApp ? "wrong-browser" : "share-menu";
}

export function readInstallHint(): InstallHint {
  if (typeof navigator === "undefined") return null;
  return installHintFor({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    installed:
      (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      window.matchMedia?.("(display-mode: standalone)").matches === true,
  });
}
