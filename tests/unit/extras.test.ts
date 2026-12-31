import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { layoutPrint, stampDpi } from "@/lib/booth/print";
import { BOOTH_TEMPLATES } from "@/lib/booth/templates";
import { loopOrder } from "@/lib/camera/burst";
import {
  addCapture,
  createRoll,
  getCapture,
  updateCapture,
} from "@/lib/db/repo";
import type { Capture, Strip } from "@/lib/db/types";
import { rollFiles, rollNotes } from "@/lib/roll/save-roll";
import { crc32, makeZip } from "@/lib/zip";

describe("a burst", () => {
  it("runs forwards and back without holding on an end", () => {
    expect(loopOrder(4)).toEqual([0, 1, 2, 3, 2, 1]);
  });

  it("goes round enough times to be watched, and always whole", () => {
    const order = loopOrder(4, 20);
    expect(order.length).toBeGreaterThanOrEqual(20);
    expect(order.length % 6).toBe(0);
    for (let i = 0; i < order.length; i++) {
      expect(Math.abs(order[i] - order[(i + 1) % order.length])).toBe(1);
    }
  });

  it("copes with having nothing to show", () => {
    expect(loopOrder(0, 10)).toEqual([]);
    expect(loopOrder(1, 10)).toEqual([0]);
  });
});

describe("the print sheet", () => {
  it.each(BOOTH_TEMPLATES)(
    "fits two whole copies of $id, apart and in proportion",
    (template) => {
      const sheet = layoutPrint(template.width, template.height);
      expect([sheet.width, sheet.height].sort((a, b) => a - b)).toEqual([
        1200, 1800,
      ]);
      const [a, b] = sheet.copies;
      for (const copy of [a, b]) {
        expect(copy.x).toBeGreaterThanOrEqual(0);
        expect(copy.y).toBeGreaterThanOrEqual(0);
        expect(copy.x + copy.width).toBeLessThanOrEqual(sheet.width);
        expect(copy.y + copy.height).toBeLessThanOrEqual(sheet.height);
        expect(copy.width / copy.height).toBeCloseTo(
          template.width / template.height,
          1,
        );
      }
      if (sheet.stacked) expect(a.y + a.height).toBeLessThan(b.y);
      else expect(a.x + a.width).toBeLessThan(b.x);
    },
  );

  it("puts a tall strip side by side on an upright sheet", () => {
    expect(layoutPrint(600, 1800)).toMatchObject({
      width: 1200,
      height: 1800,
      stacked: false,
    });
  });

  it("writes the real size into a JPEG and leaves anything else alone", () => {
    const jfif = new Uint8Array(20);
    jfif.set([
      0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1,
      0, 1,
    ]);
    stampDpi(jfif);
    expect([...jfif.slice(13, 18)]).toEqual([1, 1, 44, 1, 44]);
    const other = new Uint8Array(20).fill(7);
    stampDpi(other);
    expect(other.every((byte) => byte === 7)).toBe(true);
  });
});

describe("saving a whole roll", () => {
  const photo = (over: Partial<Capture>) =>
    ({
      blob: new Blob(["p"], { type: "image/jpeg" }),
      createdAt: 0,
      ...over,
    }) as Capture;

  it("computes the standard checksum", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("lists every file where it really is", async () => {
    const modified = new Date(2026, 5, 7, 8, 9, 10);
    const zip = await makeZip([
      { name: "a.txt", blob: new Blob(["hello"]), modified },
      { name: "é.txt", blob: new Blob(["there you are"]), modified },
    ]);
    const bytes = new Uint8Array(await zip.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const end = bytes.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);

    let at = view.getUint32(end + 16, true);
    const found: string[] = [];
    for (let i = 0; i < 2; i++) {
      expect(view.getUint32(at, true)).toBe(0x02014b50);
      const size = view.getUint32(at + 24, true);
      const nameLength = view.getUint16(at + 28, true);
      const local = view.getUint32(at + 42, true);
      expect(view.getUint32(local, true)).toBe(0x04034b50);
      const start = local + 30 + nameLength;
      found.push(new TextDecoder().decode(bytes.slice(start, start + size)));
      at += 46 + nameLength;
    }
    expect(found).toEqual(["hello", "there you are"]);
  });

  it("includes photos, bursts, strips and clips under names of their own", () => {
    const motion = {
      blob: new Blob(["m"]),
      mimeType: "video/mp4",
      durationMs: 1,
    };
    const strip = {
      blob: new Blob(["s"], { type: "image/png" }),
      createdAt: 0,
      motion,
    } as Strip;
    const names = rollFiles(
      "Bea's night",
      [photo({ motion }), photo({})],
      [strip],
    ).map((file) => file.name);
    expect(new Set(names).size).toBe(5);
    expect(names.filter((name) => name.endsWith(".mp4"))).toHaveLength(2);
    expect(names[0]).toMatch(/-01\.jpg$/);
  });

  it("keeps what was written on the backs, by frame", async () => {
    expect(rollNotes([photo({}), photo({ note: "  " })])).toBeNull();
    const notes = rollNotes([photo({}), photo({ note: "Bea, asleep" })]);
    expect(await notes!.text()).toBe("2. Bea, asleep\n");
  });
});

describe("things that finish together", () => {
  let id = "";
  beforeEach(async () => {
    const roll = await createRoll({ title: "Together" });
    const capture = await addCapture({
      rollId: roll.id,
      blob: new Blob(["x"]),
      thumb: new Blob(["x"]),
      width: 1,
      height: 1,
      filterId: "2003",
      profileId: "everyday",
      aspect: "original",
      source: "camera",
      mirrored: false,
    });
    id = capture.id;
  });

  it("keeps a note, a favourite and an upload made at the same moment", async () => {
    await Promise.all([
      updateCapture(id, { note: "hi" }),
      updateCapture(id, { favorite: true }),
      updateCapture(id, { syncState: "synced" }),
    ]);
    expect(await getCapture(id)).toMatchObject({
      note: "hi",
      favorite: true,
      syncState: "synced",
    });
  });
});
