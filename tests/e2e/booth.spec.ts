import { expect, test } from "@playwright/test";
import { countStore, open, readStripMotion } from "./helpers";

test("runs a booth sequence and composes a strip", async ({ page }) => {
  await open(page, "/booth");
  await expect(page.getByRole("heading", { name: "Choose a booth" })).toBeVisible();

  // Two shots keeps the sequence short; the mechanism is identical for four.
  await page.getByRole("link", { name: /Instant Pair/ }).click();
  await expect(page).toHaveURL(/\/booth\/run/);

  const start = page.getByRole("button", { name: "Start the booth" });
  await expect(start).toBeVisible({ timeout: 15_000 });

  await start.click();

  // The sequence is autonomous: no per-shot confirmation, and it lands on the
  // editor by itself once the template is full.
  await expect(page.getByRole("heading", { name: "Your strip" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByAltText("Your finished photo strip")).toBeVisible({ timeout: 15_000 });

  await page.getByLabel("Caption").fill("e2e");
  await page.getByRole("button", { name: "Keep it" }).click();

  await expect(page).toHaveURL(/\/rolls\?tab=booth/, { timeout: 20_000 });
  await expect.poll(() => countStore(page, "strips"), { timeout: 20_000 }).toBe(1);
});

test("offers every booth layout with an honest shot count", async ({ page }) => {
  await open(page, "/booth");
  const cards = page.getByRole("link", { name: /shot/i });
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThanOrEqual(8);
});

test("records the whole shoot and saves the clip with the strip", async ({ page }) => {
  await open(page, "/booth");
  await page.getByRole("link", { name: /Instant Pair/ }).click();

  const start = page.getByRole("button", { name: "Start the booth" });
  await expect(start).toBeVisible({ timeout: 15_000 });

  // The shoot is advertised as filmed before it starts, not after.
  await expect(page.getByText(/The whole shoot is filmed, with sound/)).toBeVisible();

  // Timed, so the speed assertion below can be relative to how long the shoot
  // actually ran. A fixed threshold is flaky: the sequence takes longer on a
  // loaded machine, and a longer shoot makes a longer clip.
  const startedAt = Date.now();
  await start.click();

  // Recording runs for the whole sequence, so the indicator is live mid-shoot.
  // Matched on its announced text rather than the `status` role, which the
  // toast container also uses, and which takes no name from its content.
  await expect(page.getByText("Recording a clip of this shoot")).toBeAttached();

  await expect(page.getByRole("heading", { name: "Your strip" })).toBeVisible({
    timeout: 30_000,
  });
  const shootSeconds = (Date.now() - startedAt) / 1000;

  // A clip exists, so the editor offers it as its own action.
  const clipAction = page.getByTestId("clip-action");
  await expect(clipAction).toBeVisible();
  await expect(page.getByText(/A clip of the shoot is saved with it/)).toBeVisible();

  // The recording is watchable in the app, and — more importantly — the file
  // actually decodes. A stored blob that no player can open would satisfy a
  // size assertion while being worthless.
  await clipAction.click();
  // Watchable at once, drawn live in the strip, while the file is being made.
  await expect(page.getByTestId("clip-live").or(page.getByTestId("clip-video"))).toBeVisible();
  const video = page.getByTestId("clip-video");
  await expect(video).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(
      () =>
        video.evaluate(
          (element) =>
            (element as HTMLVideoElement).readyState >= 2 &&
            Number.isFinite((element as HTMLVideoElement).duration),
        ),
      { timeout: 15_000 },
    )
    .toBe(true);
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Keep it" }).click();
  await expect(page).toHaveURL(/\/rolls\?tab=booth/, { timeout: 20_000 });
  await expect.poll(() => countStore(page, "strips"), { timeout: 20_000 }).toBe(1);

  // The clip is the strip itself, so the file has the strip's shape and not the
  // camera's.
  await expect
    .poll(async () => (await readStripMotion(page)).speed, { timeout: 30_000 })
    .toBe(1.5);

  // The bytes actually landed in IndexedDB, and are a real clip.
  const motion = await readStripMotion(page);
  expect(motion.hasMotion).toBe(true);
  expect(motion.size).toBeGreaterThan(1000);
  expect(motion.mimeType).toMatch(/^video\/(webm|mp4)/);

  // The speed-up is baked into the file, not applied by the player: a mall
  // photobooth hands you a recap that is already fast, and so does this. The
  // stored bytes are decoded above, so this is the real playable duration.
  expect(motion.speed).toBe(1.5);
  expect(motion.playableAspect).toBeCloseTo(motion.stripAspect, 1);
  // Instant Pair at a three second interval runs roughly eight seconds; at
  // 1.5x the file itself should come out appreciably shorter than that.
  expect(motion.playableSeconds).toBeGreaterThan(0);
  // The stored file is meaningfully shorter than the shoot it came from, which
  // is only true if the frames themselves were re-encoded faster.
  expect(motion.playableSeconds).toBeLessThan(shootSeconds * 0.85);

  // And it stays reachable once the editor is gone.
  // Saving lands on the booth shelf, where the clip stays reachable.
  await expect(page.getByRole("tab", { name: "Booth" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("button", { name: "Watch the clip of this shoot" })).toBeVisible();
});
