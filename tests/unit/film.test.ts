import { describe, expect, it } from "vitest";
import { movingSlots } from "@/lib/booth/compositor";
import { isolateHighlights, makeRandom, softBlur } from "@/lib/filters/canvas";
import { FILTER_PRESETS } from "@/lib/filters/presets";
import { MAX_LEAK_REACH, planWear } from "@/lib/filters/wear";
import { installHintFor } from "@/lib/platform";
import { layoutPoster, pickPhotos, POSTER_COLUMNS, wrapTitle } from "@/lib/roll/poster";

describe("film wear", () => {
  const plans = Array.from({ length: 400 }, (_, seed) => planWear(1, makeRandom(seed * 7919)));

  it("is the same for the same shot and different for the next", () => {
    expect(planWear(0.9, makeRandom(5))).toEqual(planWear(0.9, makeRandom(5)));
    expect(planWear(0.9, makeRandom(5))).not.toEqual(planWear(0.9, makeRandom(6)));
  });

  it("leaves unworn film alone", () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(planWear(0, makeRandom(seed))).toEqual({
        leak: null,
        specks: [],
        hair: null,
        scratch: null,
      });
    }
  });

  it("leaks into some frames, not all of them, and never as far as the middle", () => {
    const leaks = plans.flatMap((plan) => (plan.leak ? [plan.leak] : []));
    expect(leaks.length / plans.length).toBeGreaterThan(0.3);
    expect(leaks.length / plans.length).toBeLessThan(0.7);
    for (const leak of leaks) expect(leak.reach).toBeLessThanOrEqual(MAX_LEAK_REACH);
  });

  it("keeps hairs off the middle, where faces are", () => {
    const hairs = plans.flatMap((plan) => (plan.hair ? [plan.hair] : []));
    expect(hairs.length).toBeGreaterThan(0);
    for (const hair of hairs) expect(Math.abs(hair.x - 0.5)).toBeGreaterThanOrEqual(0.3);
  });

  it("is only on film", () => {
    const worn = FILTER_PRESETS.filter((preset) => preset.wear);
    expect(worn.map((preset) => preset.id)).toContain("disposable");
    for (const preset of worn) {
      expect(["Film", "Experimental", "Digicam"]).toContain(preset.category);
      if (preset.category === "Digicam") expect(preset.id).toBe("polaroid");
    }
  });
});

describe("bloom without canvas filters", () => {
  it("keeps the highlights and drops the rest", () => {
    const data = new Uint8ClampedArray([250, 250, 250, 255, 40, 40, 40, 255]);
    isolateHighlights(data);
    expect(data[0]).toBe(255);
    expect(data[4]).toBe(0);
  });

  it("spreads a point of light evenly without making more of it", () => {
    const size = 41;
    const data = new Uint8ClampedArray(size * size * 4).fill(0);
    for (let y = 18; y < 23; y++) for (let x = 18; x < 23; x++) data[(y * size + x) * 4] = 255;
    const sum = () => data.reduce((total, value) => total + value, 0);
    const before = sum();
    softBlur(data, size, size, 2.4);
    const red = (x: number, y: number) => data[(y * size + x) * 4];
    expect(red(20, 20)).toBeLessThan(255);
    expect(red(15, 20)).toBeGreaterThan(0);
    expect(red(15, 20)).toBe(red(25, 20));
    // Rows are rounded before columns, so the two may differ by a level.
    expect(Math.abs(red(20, 15) - red(15, 20))).toBeLessThanOrEqual(1);
    expect(Math.abs(sum() - before) / before).toBeLessThan(0.1);
  });
});

describe("the moving strip", () => {
  it("freezes each well as its photograph is taken", () => {
    const marks = [3000, 7000, 11000];
    expect(movingSlots(marks, 0)).toEqual([0, 1, 2]);
    expect(movingSlots(marks, 3000)).toEqual([1, 2]);
    expect(movingSlots(marks, 10999)).toEqual([2]);
    expect(movingSlots(marks, Number.POSITIVE_INFINITY)).toEqual([]);
  });
});

describe("roll poster", () => {
  it.each([1, 2, 6, 7, 9, 40])("covers the sheet exactly once for %i photos", (total) => {
    for (let variant = 0; variant < 13; variant++) {
      const { rows, tiles } = layoutPoster(total, variant);
      const cells = new Map<string, number>();
      for (const tile of tiles) {
        for (let x = 0; x < tile.columns; x++) {
          for (let y = 0; y < tile.rows; y++) {
            const key = `${tile.column + x},${tile.row + y}`;
            cells.set(key, (cells.get(key) ?? 0) + 1);
          }
        }
        if (tile.content.kind === "photo") expect(tile.content.index).toBeLessThan(total);
        if (tile.content.kind === "shape") expect(tile.content.fill).not.toBe(tile.ground);
      }
      expect(cells.size).toBe(rows * POSTER_COLUMNS);
      expect([...cells.values()].every((count) => count === 1)).toBe(true);
    }
  });

  it("never shows a photograph twice", () => {
    for (const total of [3, 8, 11, 100]) {
      for (let variant = 0; variant < 20; variant++) {
        const picked = pickPhotos(total, 8, variant);
        expect(new Set(picked).size).toBe(picked.length);
        expect(picked.length).toBe(Math.min(total, 8));
      }
    }
  });

  it("wraps a title, and refuses one that cannot fit", () => {
    const measure = (line: string) => line.length * 10;
    expect(wrapTitle("Dinner with Sam", 110, 2, measure)).toEqual(["Dinner with", "Sam"]);
    expect(wrapTitle("Dinner with Sam", 60, 2, measure)).toBeNull();
    expect(wrapTitle("Unbelievable", 60, 4, measure)).toBeNull();
  });
});

describe("install hint", () => {
  const iphone =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
  const safari = `${iphone} Version/18.0 Mobile/15E148 Safari/604.1`;
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15";
  const probe = (userAgent: string, maxTouchPoints = 5, installed = false) =>
    installHintFor({ userAgent, maxTouchPoints, installed });

  it("explains it on an iPhone or iPad, until it is installed", () => {
    expect(probe(safari)).toBe("share-menu");
    expect(probe(mac)).toBe("share-menu");
    expect(probe(safari, 5, true)).toBeNull();
  });

  it("sends people out of an app's own browser", () => {
    expect(probe(`${iphone} Mobile/15E148 [FBAN/FBIOS;FBAV/450.0]`)).toBe("wrong-browser");
    expect(probe(`${iphone} Mobile/15E148 Instagram 300.0`)).toBe("wrong-browser");
  });

  it("says nothing anywhere else", () => {
    expect(probe(mac, 0)).toBeNull();
    expect(probe("Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/126 Safari/537.36")).toBeNull();
  });
});
