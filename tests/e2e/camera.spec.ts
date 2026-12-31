import { expect, test } from "@playwright/test";
import { countStore, open } from "./helpers";

/**
 * The flow the whole product exists for: open the app, name a moment, take a
 * photograph, find it in the roll. If this passes, Pitik works.
 */

test("takes a photo and files it under a named roll", async ({ page }) => {
  await open(page, "/");

  await page.getByRole("button", { name: /Start a Roll/i }).click();
  await page.getByLabel("Roll name").fill("Playwright night");
  await page.getByRole("button", { name: "Start shooting" }).click();

  await expect(page).toHaveURL(/\/camera/);
  await expect(page.getByText("Playwright night")).toBeVisible();

  // The camera opens on arrival — there is no button to press.

  const shutter = page.getByRole("button", { name: "Take a photo" });
  await expect(shutter).toBeVisible({ timeout: 15_000 });

  await shutter.click();
  await expect.poll(() => countStore(page, "captures"), { timeout: 15_000 }).toBe(1);

  // The exposure counter on the camera back is the visible confirmation.
  await expect(page.getByText("1 shot taken")).toBeAttached();
});

test("shoots several frames in a row without blocking", async ({ page }) => {
  await open(page, "/camera");

  const shutter = page.getByRole("button", { name: "Take a photo" });
  await expect(shutter).toBeVisible({ timeout: 15_000 });

  // Rapid fire: no confirmation screen may appear between shots.
  for (let i = 0; i < 4; i++) {
    await shutter.click();
    await page.waitForTimeout(120);
  }

  await expect.poll(() => countStore(page, "captures"), { timeout: 20_000 }).toBe(4);
  await expect(shutter).toBeVisible();
});

test("files camera photos in the camera library, not an invented roll", async ({ page }) => {
  await open(page, "/camera");
  const shutter = page.getByRole("button", { name: "Take a photo" });
  await expect(shutter).toBeVisible({ timeout: 15_000 });
  await shutter.click();
  await expect.poll(() => countStore(page, "captures"), { timeout: 15_000 }).toBe(1);

  // Shooting without starting a roll must not create one: a photograph is not
  // a decision to begin a named session.
  await expect
    .poll(() => countStore(page, "rolls"), { timeout: 10_000 })
    .toBeLessThanOrEqual(1);
  await expect(page.getByRole("heading", { name: "Rolls" })).toHaveCount(0);

  await page.getByRole("link", { name: "Open your camera photos" }).click();
  await expect(page).toHaveURL(/\/rolls\?tab=camera/);
  await expect(page.getByRole("tab", { name: "Camera" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  const frame = page.getByRole("button", { name: /^Frame 1/ });
  await expect(frame).toBeVisible();

  await frame.click();
  await expect(page.getByRole("button", { name: "Add to favourites" })).toBeVisible();

  await page.getByRole("button", { name: "Add to favourites" }).click();
  await expect(page.getByRole("button", { name: "Remove from favourites" })).toBeVisible();
});

test("keeps photos on the device when there is no network", async ({ page, context }) => {
  await open(page, "/camera");
  await expect(page.getByRole("button", { name: "Take a photo" })).toBeVisible({
    timeout: 15_000,
  });

  await context.setOffline(true);
  await page.getByRole("button", { name: "Take a photo" }).click();

  await expect.poll(() => countStore(page, "captures"), { timeout: 15_000 }).toBe(1);
  await expect(page.getByText(/Offline — the camera still works/)).toBeVisible();
});

test("fires the shutter from the keyboard", async ({ page }) => {
  await open(page, "/camera");
  const shutter = page.getByRole("button", { name: "Take a photo" });
  await expect(shutter).toBeVisible({ timeout: 15_000 });

  await shutter.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => countStore(page, "captures"), { timeout: 15_000 }).toBe(1);

  // And a pointer press is still exactly one photograph, not one per event.
  await shutter.click();
  await expect.poll(() => countStore(page, "captures"), { timeout: 15_000 }).toBe(2);
  await page.waitForTimeout(500);
  expect(await countStore(page, "captures")).toBe(2);
});

test("keeps the shutter and the whole viewfinder on screen held sideways", async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await open(page, "/camera");
  const shutter = page.getByRole("button", { name: "Take a photo" });
  await expect(shutter).toBeVisible({ timeout: 15_000 });
  await expect(shutter).toBeInViewport({ ratio: 1 });

  // Beside the controls the picture keeps most of the height. Stacked above
  // them it was a sliver.
  const video = await page.locator("video").boundingBox();
  expect(video?.height).toBeGreaterThan(200);
});

test("stops filing into a roll once you step out of it", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("button", { name: /Start a Roll/i }).click();
  await page.getByLabel("Roll name").fill("Short one");
  await page.getByRole("button", { name: "Start shooting" }).click();

  const shutter = page.getByRole("button", { name: "Take a photo" });
  await expect(shutter).toBeVisible({ timeout: 15_000 });
  await shutter.click();
  await expect(page.getByText("1 shot taken")).toBeAttached();

  await page.getByRole("button", { name: "Stop shooting into this roll" }).click();
  await expect(page.getByText("Short one")).toHaveCount(0);
  await expect(page.getByText("0 shots taken")).toBeAttached();
  await shutter.click();
  await expect(page.getByText("1 shot taken")).toBeAttached();

  // Two photographs, and only the first belongs to the roll.
  await open(page, "/rolls?tab=rolls");
  await expect(page.getByRole("link", { name: "Short one, 1 photo" })).toBeVisible();
});

test("picks up whichever camera the wheel comes to rest on", async ({ page }) => {
  await open(page, "/camera");
  const wheel = page.getByRole("radiogroup", { name: "Camera model" });
  await expect(wheel).toBeVisible({ timeout: 15_000 });
  // It opens on a camera by itself, and that must not count as turning it.
  await expect(wheel.getByRole("radio", { checked: true })).toHaveText(/PowerShot/);

  // Mobile projects have no mouse wheel, so the turn is dispatched as one.
  await wheel.evaluate((strip) => {
    strip.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaX: 400 }));
    strip.scrollTo({ left: strip.scrollWidth });
  });
  await expect(wheel.getByRole("radio").last()).toBeChecked();
});

test("keeps a disposable's photographs out of sight until it develops", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("button", { name: /Start a Roll/i }).click();
  await page.getByLabel("Roll name").fill("No peeking");
  await page.getByRole("checkbox", { name: /Make it a disposable/ }).check();
  await page.getByRole("button", { name: "Start shooting" }).click();

  const shutter = page.getByRole("button", { name: "Take a photo" });
  await expect(shutter).toBeVisible({ timeout: 15_000 });
  await shutter.click();
  await expect(page.getByText("23 shots left")).toBeAttached();
  // Not even the last one, beside the shutter.
  await expect(page.getByRole("link", { name: /still developing/ })).toBeVisible();
  await expect(page.locator("main img")).toHaveCount(0);

  await open(page, "/");
  const roll = page.getByRole("link", { name: "No peeking, 1 photo" });
  await expect(roll.getByText("Developing")).toBeVisible();
  await expect(page.locator("main img")).toHaveCount(0);

  // Opened early, it takes its place at the top.
  await roll.click();
  await page.getByRole("button", { name: "Develop it now" }).click();
  await expect(page.getByRole("button", { name: /^Frame 1/ })).toBeVisible();
  await open(page, "/");
  await expect(page.locator("main img").first()).toBeVisible();
  await page.getByRole("link", { name: "Open the camera" }).first().click();
  await expect(page.getByRole("link", { name: "Open this roll" })).toBeVisible({
    timeout: 15_000,
  });
});
