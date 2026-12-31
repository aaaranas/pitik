import { devices, expect, test } from "@playwright/test";
import { countStore, open } from "./helpers";

test("puts two presses on one frame", async ({ page }) => {
  await open(page, "/camera");
  const shutter = page.getByRole("button", { name: "Take a photo" });
  await expect(shutter).toBeVisible({ timeout: 15_000 });

  await page.getByRole("button", { name: "Double exposure off" }).click();
  await shutter.click();
  // The first is held up to line the second one against, and not yet a photo.
  await expect(page.getByTestId("exposure-ghost")).toBeVisible();
  await expect(page.getByText("First exposure taken. Take the second.")).toBeAttached();
  expect(await countStore(page, "captures")).toBe(0);

  await shutter.click();
  await expect.poll(() => countStore(page, "captures"), { timeout: 15_000 }).toBe(1);
  await expect(page.getByTestId("exposure-ghost")).toHaveCount(0);
  // One at a time, like the lever on a real one.
  await expect(page.getByRole("button", { name: "Double exposure off" })).toBeVisible();
});

test("two quick presses still make one double exposure", async ({ page }) => {
  await open(page, "/camera");
  const shutter = page.getByRole("button", { name: "Take a photo" });
  await expect(shutter).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Double exposure off" }).click();
  await shutter.click();
  await shutter.click();
  await shutter.click();
  // Two for the double, and the third is a photo of its own.
  await expect.poll(() => countStore(page, "captures"), { timeout: 15_000 }).toBe(2);
});

test("keeps a first exposure whose second never came", async ({ page }) => {
  await open(page, "/camera");
  const shutter = page.getByRole("button", { name: "Take a photo" });
  await expect(shutter).toBeVisible({ timeout: 15_000 });

  await page.getByRole("button", { name: "Double exposure off" }).click();
  await shutter.click();
  await expect(page.getByTestId("exposure-ghost")).toBeVisible();
  await page.getByRole("button", { name: "Double exposure on" }).click();
  await expect.poll(() => countStore(page, "captures"), { timeout: 15_000 }).toBe(1);

  // And when the camera is left half way through.
  await page.getByRole("button", { name: "Double exposure off" }).click();
  await shutter.click();
  await expect(page.getByTestId("exposure-ghost")).toBeVisible();
  await page.getByRole("link", { name: "Leave the camera" }).click();
  await expect.poll(() => countStore(page, "captures"), { timeout: 15_000 }).toBe(2);
});

test("makes a poster of a roll", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("button", { name: /Start a Roll/i }).click();
  await page.getByLabel("Roll name").fill("Poster night");
  await page.getByRole("button", { name: "Start shooting" }).click();
  const shutter = page.getByRole("button", { name: "Take a photo" });
  await expect(shutter).toBeVisible({ timeout: 15_000 });
  await shutter.click();
  await expect.poll(() => countStore(page, "captures"), { timeout: 15_000 }).toBe(1);

  await page.getByRole("link", { name: "Leave the camera" }).click();
  await page.getByRole("button", { name: "Make a poster of this roll" }).click();
  const poster = page.getByAltText("Poster of Poster night");
  await expect(poster).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => poster.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1080);

  const first = await poster.getAttribute("src");
  await page.getByRole("button", { name: "Shuffle" }).click();
  await expect(poster).not.toHaveAttribute("src", first!);
});

test.describe("on an iPhone", () => {
  test.use({ userAgent: devices["iPhone 14"].userAgent });

  test("explains how to install, until told not to", async ({ page }) => {
    await open(page, "/");
    await page.getByRole("button", { name: "Show me how" }).click();
    await expect(page.getByText("Tap Add to Home Screen, then Add.")).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByText("Keep Pitik on your Home Screen")).toHaveCount(0);

    await open(page, "/settings");
    await expect(page.getByRole("button", { name: "Show me how" })).toBeVisible();
  });

  test("does not offer a buzz the phone cannot give", async ({ page }) => {
    await page.addInitScript(() => {
      delete (Navigator.prototype as { vibrate?: unknown }).vibrate;
    });
    await open(page, "/settings");
    await expect(page.getByText("Shutter sound")).toBeVisible();
    await expect(page.getByText("Haptics")).toHaveCount(0);
  });
});
