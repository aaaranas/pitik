import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { open, readStripMotion } from "./helpers";

/**
 * What prints is what was on the screen.
 *
 * Chromium's synthetic camera is close enough to symmetrical to hide a flip, so
 * this one feeds it a scene with sides: red on the camera's left, blue on its
 * right. It is still the real capture path, only a different picture.
 */
const WIDTH = 640;
const HEIGHT = 480;

function sidedScene(): string {
  const chroma = (left: number, right: number) => {
    const plane = Buffer.alloc((WIDTH / 2) * (HEIGHT / 2), right);
    for (let row = 0; row < HEIGHT / 2; row++) {
      plane.fill(left, row * (WIDTH / 2), row * (WIDTH / 2) + WIDTH / 4);
    }
    return plane;
  };
  const frame = Buffer.concat([
    Buffer.from("FRAME\n"),
    Buffer.alloc(WIDTH * HEIGHT, 90),
    chroma(100, 220),
    chroma(220, 100),
  ]);
  // Per process: both projects may be writing at once.
  const path = join(tmpdir(), `pitik-sided-${process.pid}.y4m`);
  writeFileSync(
    path,
    Buffer.concat([
      Buffer.from(`YUV4MPEG2 W${WIDTH} H${HEIGHT} F10:1 Ip A1:1 C420jpeg\n`),
      frame,
      frame,
    ]),
  );
  return path;
}

test.use({
  launchOptions: {
    executablePath: process.env.PITIK_CHROMIUM_PATH || undefined,
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${sidedScene()}`,
    ],
  },
});

test("prints the strip and the clip the way round the preview showed them", async ({ page }) => {
  await open(page, "/booth/run?template=classic-4");
  const start = page.getByRole("button", { name: "Start the booth" });
  await expect(start).toBeVisible({ timeout: 15_000 });
  // The preview is a mirror, so the camera's red left shows on the right.
  await expect(page.locator("video")).toHaveCSS("transform", "matrix(-1, 0, 0, 1, 0, 0)");

  await start.click();
  await expect(page.getByAltText("Your finished photo strip")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Keep it" }).click();
  await expect(page).toHaveURL(/\/rolls\?tab=booth/, { timeout: 20_000 });
  // Saving does not wait for the clip. It is finished behind the next screen.
  await expect.poll(async () => (await readStripMotion(page)).speed, { timeout: 30_000 }).toBe(1.5);

  const sides = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("pitik");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const [strip] = await new Promise<{ blob: Blob; motion?: { blob: Blob; flip?: boolean } }[]>(
      (resolve) => {
        const read = db.transaction("strips").objectStore("strips").getAll();
        read.onsuccess = () => resolve(read.result);
      },
    );

    const read = (source: CanvasImageSource, width: number, height: number) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d")!;
      context.drawImage(source, 0, 0);
      const at = (x: number) => {
        const [red, , blue] = context.getImageData(width * x, height * 0.25, 1, 1).data;
        return red > blue ? "red" : "blue";
      };
      return [at(0.2), at(0.8)];
    };

    const image = await createImageBitmap(strip.blob);
    const video = document.createElement("video");
    video.muted = true;
    video.src = URL.createObjectURL(strip.motion!.blob);
    await video.play();
    await new Promise((resolve) => setTimeout(resolve, 300));

    return {
      strip: read(image, image.width, image.height),
      clip: read(video, video.videoWidth, video.videoHeight),
      clipStillNeedsTurning: Boolean(strip.motion!.flip),
    };
  });

  expect(sides).toEqual({
    strip: ["blue", "red"],
    clip: ["blue", "red"],
    clipStillNeedsTurning: false,
  });
});
