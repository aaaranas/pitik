/**
 * Pitik service worker.
 *
 * Hand-written rather than generated, because this app's caching needs are
 * unusual and small: the *photos* are already local (IndexedDB owns them), so
 * the worker only has to keep the application shell reachable. It must never
 * cache anything user-generated and never touch the Supabase origin.
 *
 * Strategies:
 *   navigations        network-first, falling back to a precached page, then /offline
 *   /_next/static/*    cache-first (content-hashed, safe to keep forever)
 *   same-origin assets stale-while-revalidate
 *   everything else    straight to the network
 */

// Two halves, for two reasons. The build id arrives in the registration URL, so
// every deploy installs a new worker with its own caches. The number in front is
// bumped by hand when something *unhashed* changes meaning — the icons above
// all, which are served cache-first under filenames that never change.
const BUILD = new URL(self.location.href).searchParams.get("v") || "dev";
const VERSION = `pitik-v5-${BUILD}`;
const SHELL_CACHE = `${VERSION}-shell`;
const ASSET_CACHE = `${VERSION}-assets`;
const OFFLINE_URL = "/offline";

/**
 * Every screen that works without a connection.
 *
 * Fetched at install, scripts and fonts included, because "the camera still
 * works offline" has to be true for someone who installed the app and never
 * happened to open the camera before the signal went.
 */
const SHELL_PAGES = [OFFLINE_URL, "/", "/camera", "/booth", "/booth/run", "/rolls", "/settings"];

/**
 * A roll's page is the same shell for every roll: the server only echoes the id
 * back and IndexedDB supplies the rest. So one copy is kept under a stand-in id,
 * and the real one is written in when a roll is opened offline.
 */
const ROLL_PLACEHOLDER = "offline-roll-shell";
const ROLL_SHELL_URL = `/rolls/${ROLL_PLACEHOLDER}`;
const ROLL_PATH = /^\/rolls\/([A-Za-z0-9-]+)$/;

const SHELL_FILES = ["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

/** How long a weak signal gets before a saved copy is used instead. */
const NAVIGATION_TIMEOUT_MS = 4000;

/** Stores a page and everything its markup asks for. */
async function precachePage(url) {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) return;
  const html = await response.clone().text();
  const [shell, assets] = await Promise.all([caches.open(SHELL_CACHE), caches.open(ASSET_CACHE)]);
  const files = new Set(html.match(/\/_next\/static\/[\w\-./~%?=]+/g) ?? []);
  await Promise.allSettled(
    [...files].map(async (file) => {
      if (!(await assets.match(file))) await assets.add(file);
    }),
  );
  // The camera's parts are named only in the stylesheet, so the page's own markup
  // does not lead to them.
  await Promise.allSettled(
    [...files]
      .filter((file) => file.includes(".css"))
      .map(async (file) => {
        const css = await (await assets.match(file))?.text();
        const pictures = css?.match(/[^\s"'()]+\.webp/g) ?? [];
        await Promise.allSettled(
          pictures.map(async (path) => {
            const { href } = new URL(path, new URL(file, self.location.origin));
            if (!(await assets.match(href))) await assets.add(href);
          }),
        );
      }),
  );
  // Last, so a page is only ever offered once what it needs is here too.
  await shell.put(url, response);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // Individually settled, so one 404 during a deploy can't fail the install.
      await Promise.allSettled([
        ...SHELL_FILES.map((url) => cache.add(url)),
        ...[...SHELL_PAGES, ROLL_SHELL_URL].map(precachePage),
      ]);
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key)),
      );
      // Take over open tabs immediately; the page only activates a new worker
      // after the user agrees to reload, so this can't swap code mid-session.
      await self.clients.claim();
    })(),
  );
});

/**
 * The page asks for the update once the user has accepted it. Never called
 * automatically: replacing the worker under a live camera session risks
 * dropping a photo that hasn't finished encoding.
 */
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

function isSameOrigin(url) {
  return url.origin === self.location.origin;
}

/** The best saved copy of a page: exact, then ignoring its query, then a roll. */
async function savedPage(request) {
  const cache = await caches.open(SHELL_CACHE);
  // Every query this app uses is read on the client, so the bare page will do.
  const cached =
    (await cache.match(request)) ?? (await cache.match(request, { ignoreSearch: true }));
  if (cached) return cached;

  const rollId = new URL(request.url).pathname.match(ROLL_PATH)?.[1];
  const shell = rollId ? await cache.match(ROLL_SHELL_URL) : undefined;
  if (!shell) return undefined;
  const headers = new Headers(shell.headers);
  // Both describe the bytes as they were, not as they are about to be.
  headers.delete("content-length");
  headers.delete("content-encoding");
  return new Response((await shell.text()).replaceAll(ROLL_PLACEHOLDER, rollId), { headers });
}

async function networkFirst(event) {
  const { request } = event;
  const network = fetch(request).then(async (response) => {
    if (response.ok) {
      const copy = response.clone();
      const cache = await caches.open(SHELL_CACHE);
      await cache.put(request, copy);
    }
    return response;
  });
  // Outlives the response when a saved copy wins the race, so the visit still
  // refreshes it; the catch keeps a lost connection from surfacing as an error.
  event.waitUntil(network.catch(() => undefined));

  const saved = await savedPage(request);
  try {
    if (!saved) return await network;
    // Two bars and a stalled request is the ordinary case at a party. Don't
    // hold a camera hostage to it when a working copy is already here.
    const slow = new Promise((resolve) => setTimeout(resolve, NAVIGATION_TIMEOUT_MS, saved));
    return await Promise.race([network, slow]);
  } catch {
    if (saved) return saved;
    const offline = await caches.match(OFFLINE_URL);
    if (offline) return offline;
    return new Response("Offline", { status: 503, statusText: "Offline" });
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached || network;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Only GET is cacheable, and anything cross-origin — Supabase above all —
  // goes straight to the network so no user photo or token is ever stored here.
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (!isSameOrigin(url)) return;

  // Sign-in codes are single-use and belong to the server alone.
  if (url.pathname.startsWith("/auth/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(event));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.destination === "style" || request.destination === "script" || request.destination === "font") {
    event.respondWith(staleWhileRevalidate(request));
  }
});
