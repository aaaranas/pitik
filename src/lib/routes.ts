/**
 * Routes that own the entire screen.
 *
 * Shared because three things have to agree about it: the shell hides its
 * navigation, `main` stops scrolling, and the update prompt stays away — a
 * banner over a shutter is a press that lands on the wrong thing.
 */
const IMMERSIVE = ["/camera", "/booth/run"];

export function isImmersive(pathname: string): boolean {
  return IMMERSIVE.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

/**
 * A same-origin path from an untrusted `next` parameter, or the fallback.
 *
 * `new URL(next, origin)` happily follows `https://elsewhere` and `//elsewhere`,
 * which turns a sign-in link into an open redirect. Resolving first and
 * comparing origins catches both, along with the backslash variants browsers
 * normalise to `//`.
 */
export function safeNextPath(next: string | null, origin: string, fallback = "/settings"): string {
  if (!next || !next.startsWith("/")) return fallback;
  try {
    const url = new URL(next, origin);
    return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : fallback;
  } catch {
    return fallback;
  }
}
