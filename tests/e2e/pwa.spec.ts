import { expect, test } from "@playwright/test";
import { open } from "./helpers";

/**
 * Installability and offline resilience.
 *
 * These run against a production build, which is the only place the service
 * worker exists — asserting them in dev would prove nothing about what ships.
 */

test("serves an installable manifest", async ({ page }) => {
  const response = await page.request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);

  const manifest = await response.json();
  expect(manifest.name).toContain("Pitik");
  expect(manifest.display).toBe("standalone");
  expect(manifest.start_url).toBe("/");

  // Chromium requires a 192px and a 512px icon before it offers installation.
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  expect(sizes).toContain("192x192");
  expect(sizes).toContain("512x512");
  expect(manifest.icons.some((icon: { purpose: string }) => icon.purpose === "maskable")).toBe(
    true,
  );

  for (const icon of manifest.icons) {
    const iconResponse = await page.request.get(icon.src);
    expect(iconResponse.ok(), `${icon.src} is missing`).toBe(true);
  }
});

test("registers a service worker and caches the offline shell", async ({ page }) => {
  await open(page, "/");

  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 20_000,
    })
    .toBe(true);

  const cachedOffline = await page.evaluate(async () => {
    const names = await caches.keys();
    for (const name of names) {
      const cache = await caches.open(name);
      if (await cache.match("/offline")) return true;
    }
    return false;
  });
  expect(cachedOffline).toBe(true);
});

test("still opens when the network is gone", async ({ page, context }) => {
  await open(page, "/");
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 20_000,
    })
    .toBe(true);

  await context.setOffline(true);
  await page.reload();

  // Either the cached home screen or the offline fallback is acceptable — what
  // must not appear is the browser's own error page. Pitik's navigation is the
  // unambiguous tell that the service worker answered.
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();

  // And the camera has to be reachable from wherever we landed, because that is
  // the thing that still works with the radio off.
  await expect(page.getByRole("link", { name: "Camera" }).first()).toBeVisible();
});

test("opens the camera and a roll offline without having visited either", async ({
  page,
  context,
}) => {
  await open(page, "/");
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 20_000,
    })
    .toBe(true);

  await context.setOffline(true);

  await open(page, "/camera");
  await expect(page.getByRole("button", { name: "Take a photo" })).toBeVisible({
    timeout: 15_000,
  });

  // A full load of an id this browser has never requested: the saved shell has
  // to come back carrying *this* id, not the stand-in it was stored under.
  await page.goto("/rolls/never-seen-before");
  await expect(page.getByRole("heading", { name: "This roll is gone" })).toBeVisible();
  expect(await page.content()).not.toContain("offline-roll-shell");
});

test("sends the security headers", async ({ page }) => {
  const headers = (await page.request.get("/")).headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).toContain("connect-src 'self'");
  expect(headers["permissions-policy"]).toContain("camera=(self)");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("never sends a request to a third party", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    // Google Fonts is the one allowed origin: `next/font` self-hosts the files
    // at build time, so this should stay empty in a production build.
    if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
      external.push(request.url());
    }
  });

  await open(page, "/");
  await open(page, "/booth");
  await open(page, "/rolls");
  await open(page, "/settings");

  expect(external, `unexpected third-party requests: ${external.join(", ")}`).toEqual([]);
});

test("keeps the development render check out of production", async ({ page }) => {
  // The route exists in the build output but must refuse to render, so the
  // reference-image tooling never ships to users.
  const response = await page.request.get("/dev/render-check");
  expect(response.status()).toBe(404);
});

test("the camera is whole offline without having been opened", async ({ page, context }) => {
  await open(page, "/");
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 20_000,
    })
    .toBe(true);

  // Its parts are pictures named only by the stylesheet, which a page's own markup
  // does not lead to.
  await context.setOffline(true);
  const missing: string[] = [];
  page.on("requestfailed", (request) => missing.push(request.url()));
  await page.goto("/camera");
  await expect(page.getByRole("button", { name: "Take a photo" })).toBeVisible({ timeout: 15_000 });
  const parts = await page.evaluate(async () => {
    const urls = new Set<string>();
    for (const node of document.querySelectorAll("*")) {
      for (const pseudo of [null, "::before"]) {
        const style = getComputedStyle(node, pseudo);
        for (const value of [style.backgroundImage, style.borderImageSource]) {
          for (const [, url] of value.matchAll(/url\("([^"]+\.webp)"\)/g)) urls.add(url);
        }
      }
    }
    return Promise.all([...urls].map(async (url) => (await fetch(url)).ok));
  });
  expect(parts.length).toBeGreaterThan(6);
  expect(parts.every(Boolean)).toBe(true);
  expect(missing.filter((url) => url.includes(".webp"))).toEqual([]);
});
