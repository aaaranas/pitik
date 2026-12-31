import { expect, type Page, test } from "@playwright/test";
import { countStore, open, readStripMotion } from "./helpers";

async function shutterOf(page: Page) {
  const shutter = page.getByRole("button", { name: "Take a photo" });
  await expect(shutter).toBeVisible({ timeout: 15_000 });
  return shutter;
}

async function startRoll(page: Page, name: string) {
  await open(page, "/");
  await page.getByRole("button", { name: /Start a Roll/i }).click();
  await page.getByLabel("Roll name").fill(name);
  await page.getByRole("button", { name: "Start shooting" }).click();
  return shutterOf(page);
}

test("holding the shutter keeps a burst with the photo", async ({ page }) => {
  await open(page, "/camera");
  const shutter = await shutterOf(page);
  await expect(page.getByText("Hold for burst")).toBeVisible();
  await shutter.hover();
  await page.mouse.down();
  await expect(page.getByText("Burst", { exact: true })).toBeAttached();
  await page.waitForTimeout(900);
  await page.mouse.up();

  // One press, one photo, whatever came with it.
  await expect
    .poll(() => countStore(page, "captures"), { timeout: 15_000 })
    .toBe(1);
});

test("a burst plays from its photo", async ({ page }) => {
  await open(page, "/camera");
  const shutter = await shutterOf(page);
  await shutter.hover();
  await page.mouse.down();
  await page.waitForTimeout(1200);
  await page.mouse.up();
  await page.getByRole("link", { name: "Open your camera photos" }).click();
  await page
    .getByRole("button", { name: /Frame 1, with a burst/ })
    .click({ timeout: 20_000 });
  await page.getByRole("button", { name: "Play the burst" }).click();
  const video = page.getByTestId("burst-video");
  await expect(video).toBeVisible();
  await expect
    .poll(() =>
      video.evaluate(
        (node: HTMLVideoElement) => node.videoWidth > 0 && node.currentTime > 0,
      ),
    )
    .toBe(true);
});

test("writes on the back of a photo", async ({ page }) => {
  await open(page, "/camera");
  await (await shutterOf(page)).click();
  await expect
    .poll(() => countStore(page, "captures"), { timeout: 15_000 })
    .toBe(1);
  await open(page, "/rolls");
  await page.getByRole("button", { name: /^Frame 1/ }).click();
  await page.getByRole("button", { name: "Write on the back" }).click();
  await page.getByRole("textbox").fill("Nobody was ready");
  // Straight off it, before the pen has settled.
  await page.getByRole("button", { name: "Close" }).click();

  await expect(
    page.getByRole("button", { name: /Frame 1, with a note/ }),
  ).toBeVisible();
  await open(page, "/rolls");
  await page.getByRole("button", { name: /Frame 1, with a note/ }).click();
  await page.getByRole("button", { name: "Read the back" }).click();
  await expect(page.getByRole("textbox")).toHaveValue("Nobody was ready");
});

test("saves a whole roll at once", async ({ page }) => {
  const shutter = await startRoll(page, "Take it home");
  await shutter.click();
  await expect
    .poll(() => countStore(page, "captures"), { timeout: 15_000 })
    .toBe(1);
  await shutter.click();
  await expect
    .poll(() => countStore(page, "captures"), { timeout: 15_000 })
    .toBe(2);
  await page.getByRole("link", { name: "Leave the camera" }).click();

  // No share sheet to hand over to, so it is a zip.
  await page.evaluate(() =>
    Object.defineProperty(navigator, "canShare", { value: () => false }),
  );
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save the whole roll" }).click();
  expect((await download).suggestedFilename()).toBe("pitik-take-it-home.zip");
});

test("retakes one shot, keeps the finishing, and prints a sheet", async ({
  page,
}) => {
  await open(page, "/booth/run?template=classic-4");
  await page
    .getByRole("button", { name: "Start the booth" })
    .click({ timeout: 15_000 });
  const strip = page.getByAltText("Your finished photo strip");
  await expect(strip).toBeVisible({ timeout: 40_000 });
  await page.getByLabel("Caption").fill("again");

  await page.getByRole("button", { name: "Retake shot 2" }).click();
  await expect(page.getByText("Shot 2 again")).toBeVisible();
  await page.getByRole("button", { name: "Keep the old one" }).click();
  await expect(page.getByLabel("Caption")).toHaveValue("again");

  await page.getByRole("button", { name: "Retake shot 2" }).click();
  await expect(strip).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("All frames in.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Retake shot/ })).toHaveCount(
    4,
  );
  await expect(page.getByLabel("Caption")).toHaveValue("again");

  await page.evaluate(() =>
    Object.defineProperty(navigator, "canShare", { value: () => false }),
  );
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Two copies/ }).click();
  expect((await download).suggestedFilename()).toBe(
    "pitik-again-strip-4x6.jpg",
  );
});

test("party mode saves each strip and gets ready for the next group", async ({
  page,
}) => {
  await open(page, "/booth");
  await page.getByRole("link", { name: /Instant Pair/ }).click();
  await page.getByRole("button", { name: "Party" }).click({ timeout: 15_000 });
  await page.getByRole("button", { name: "Start the party" }).click();

  const go = page.getByRole("button", { name: "Tap, then get in the frame" });
  await go.click();
  await expect(page.getByAltText("The strip you just made")).toBeVisible({
    timeout: 30_000,
  });
  expect(await countStore(page, "strips")).toBe(1);
  await page.getByRole("button", { name: /Next group/ }).click();
  await expect(go).toBeVisible();

  // A guest finds the way out, and is asked first.
  await page.getByRole("button", { name: "End party mode" }).click();
  await page.getByRole("button", { name: "End it" }).click();
  await expect(
    page.getByRole("button", { name: "Start the booth" }),
  ).toBeVisible();
});

test("the clip wears the look the photos were taken with", async ({ page }) => {
  await open(page, "/booth");
  await page.getByRole("link", { name: /Instant Pair/ }).click();
  await page.getByRole("button", { name: "Look" }).click({ timeout: 15_000 });
  await page.getByRole("button", { name: "Mono", exact: true }).click();
  await page.getByRole("button", { name: "Start the booth" }).click();
  await expect(page.getByAltText("Your finished photo strip")).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "Keep it" }).click();
  await expect
    .poll(async () => (await readStripMotion(page)).speed, { timeout: 30_000 })
    .toBe(1.5);

  // The synthetic camera is vivid green. Early in the clip nothing has frozen yet.
  const colour = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open("pitik");
      request.onsuccess = () => resolve(request.result);
    });
    const [strip] = await new Promise<{ motion: { blob: Blob } }[]>(
      (resolve) => {
        const read = db.transaction("strips").objectStore("strips").getAll();
        read.onsuccess = () => resolve(read.result);
      },
    );
    const video = document.createElement("video");
    video.muted = true;
    video.src = URL.createObjectURL(strip.motion.blob);
    await video.play();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(video, 0, 0);
    const [r, g, b] = context.getImageData(
      canvas.width * 0.3,
      canvas.height * 0.35,
      1,
      1,
    ).data;
    return Math.max(r, g, b) - Math.min(r, g, b);
  });
  expect(colour).toBeLessThan(24);
});
