#!/usr/bin/env node
/**
 * Renders the Pitik app icons.
 *
 * Written as a build script rather than shipping binary assets so the mark has
 * a single source of truth: change the geometry below and every size —
 * install icon, maskable icon, apple-touch icon, favicon — regenerates in
 * agreement. It draws into a raw RGBA buffer and encodes PNG with nothing but
 * Node's own zlib, which keeps the toolchain free of image dependencies.
 *
 * The colours are **read out of `globals.css`**, not copied here, for the same
 * reason `check-contrast.mjs` reads them: a copy drifts. It already had —
 * these icons once kept an old palette for weeks after the app itself had moved
 * on, because the hexes lived in this file where no gate could see them.
 *
 *   node scripts/generate-icons.mjs
 */

import { deflateSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(ROOT, "public", "icons");
const APP_DIR = join(ROOT, "src", "app");
const CSS = join(APP_DIR, "globals.css");

// ------------------------------------------------------------------- palette

function readPalette(path) {
  const css = readFileSync(path, "utf8");
  const palette = {};
  for (const [, name, hex] of css.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    palette[name] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(255);
  }
  return palette;
}

const palette = readPalette(CSS);

function colour(name) {
  const value = palette[name];
  if (!value) {
    throw new Error(
      `generate-icons: --color-${name} is not in globals.css. ` +
        `The icon mark is built from the app palette; rename it here too.`,
    );
  }
  return value;
}

const BLUE = colour("brand");
const PINK = colour("pink");
const PAPER = colour("paper-50");
const SUN = colour("sun");
const LEAF = colour("leaf");
const INK = colour("ink-900");
const TOMATO = colour("tomato");

// ------------------------------------------------------------------ drawing

/**
 * The mark: four tiles off the poster, with the shutter in the last. Given a
 * point as fractions of the icon's edge, the colour there. `shell/wordmark.tsx`
 * draws the same thing as SVG, and the two are meant to move together.
 */
const SHUTTER_RADIUS = 0.17;

function markAt(x, y) {
  if (y < 0.5) {
    if (x >= 0.5) return SUN;
    // A quarter circle standing on the tile's lower left corner.
    return Math.hypot(x, y - 0.5) < 0.5 ? PINK : BLUE;
  }
  if (x < 0.5) {
    // An arch: a half circle on a square.
    return y >= 0.75 || Math.hypot(x - 0.25, y - 0.75) < 0.25 ? PAPER : LEAF;
  }
  return Math.hypot(x - 0.75, y - 0.75) < SHUTTER_RADIUS ? TOMATO : INK;
}

/** Samples per pixel edge. Curves are the only soft edges, and 6x6 is plenty. */
const SAMPLES = 6;

/**
 * One icon.
 *
 * `fullBleed` covers the two cases that cannot have transparent corners:
 * Android's maskable icons, which may crop 20% off every edge, and iOS, which
 * turns any transparency into a white box. The tiles run to the edge either
 * way, and the shutter sits well inside the part a mask keeps.
 */
function drawIcon(size, { fullBleed }) {
  const pixels = new Uint8ClampedArray(size * size * 4);
  const radius = fullBleed ? 0 : 0.18;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const sum = [0, 0, 0];
      let covered = 0;
      for (let s = 0; s < SAMPLES * SAMPLES; s++) {
        const x = (px + ((s % SAMPLES) + 0.5) / SAMPLES) / size;
        const y = (py + (Math.floor(s / SAMPLES) + 0.5) / SAMPLES) / size;
        const cx = Math.max(radius - x, x - (1 - radius), 0);
        const cy = Math.max(radius - y, y - (1 - radius), 0);
        if (radius && Math.hypot(cx, cy) > radius) continue;
        covered++;
        const value = markAt(x, y);
        for (let c = 0; c < 3; c++) sum[c] += value[c];
      }
      const at = (py * size + px) * 4;
      if (covered) for (let c = 0; c < 3; c++) pixels[at + c] = sum[c] / covered;
      pixels[at + 3] = (covered / (SAMPLES * SAMPLES)) * 255;
    }
  }
  return pixels;
}

// -------------------------------------------------------------- PNG encoding

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(pixels, size) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // truecolour with alpha
  // Each scanline is prefixed with filter type 0; the deflate pass does the
  // real compression and these icons are flat enough not to need more.
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size * 4; x++) {
      raw[y * (size * 4 + 1) + 1 + x] = pixels[y * size * 4 + x];
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// -------------------------------------------------------------- ICO encoding

/**
 * `src/app/favicon.ico` has to be generated here too, or the rebrand stops at
 * the browser tab: Next picks that file up by convention and emits it as the
 * *first* icon link in every document, so whatever it holds wins the tab.
 *
 * Small sizes go in as uncompressed DIBs and 256 as PNG, which is the layout
 * real favicons ship and the one this file already had. A DIB inside an ICO is
 * bottom-up BGRA and carries a 1-bit AND mask after the colour data — unused
 * at 32bpp, but structurally required, so it is written as zeroes.
 */
function encodeDib(pixels, size) {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8); // colour data plus the mask
  header.writeUInt16LE(1, 12); // planes
  header.writeUInt16LE(32, 14); // bits per pixel
  header.writeUInt32LE(size * size * 4, 20);

  const colour = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const src = ((size - 1 - y) * size + x) * 4; // bottom-up
      const dst = (y * size + x) * 4;
      colour[dst] = pixels[src + 2]; // B
      colour[dst + 1] = pixels[src + 1]; // G
      colour[dst + 2] = pixels[src]; // R
      colour[dst + 3] = pixels[src + 3]; // A
    }
  }

  const maskStride = Math.ceil(size / 8 / 4) * 4;
  return Buffer.concat([header, colour, Buffer.alloc(maskStride * size)]);
}

function encodeIco(entries) {
  const directory = Buffer.alloc(6);
  directory.writeUInt16LE(1, 2); // type: icon
  directory.writeUInt16LE(entries.length, 4);

  let offset = 6 + entries.length * 16;
  const records = [];
  const payloads = [];

  for (const { size, body } of entries) {
    const record = Buffer.alloc(16);
    record[0] = size >= 256 ? 0 : size; // 0 means 256
    record[1] = size >= 256 ? 0 : size;
    record.writeUInt16LE(1, 4); // planes
    record.writeUInt16LE(32, 6); // bits per pixel
    record.writeUInt32LE(body.length, 8);
    record.writeUInt32LE(offset, 12);
    offset += body.length;
    records.push(record);
    payloads.push(body);
  }

  return Buffer.concat([directory, ...records, ...payloads]);
}

// ------------------------------------------------------------------- output

const TARGETS = [
  { file: "icon-192.png", size: 192, fullBleed: false },
  { file: "icon-512.png", size: 512, fullBleed: false },
  { file: "icon-maskable-192.png", size: 192, fullBleed: true },
  { file: "icon-maskable-512.png", size: 512, fullBleed: true },
  { file: "apple-touch-icon.png", size: 180, fullBleed: true },
  { file: "favicon-32.png", size: 32, fullBleed: false },
];

mkdirSync(OUT_DIR, { recursive: true });

for (const target of TARGETS) {
  const pixels = drawIcon(target.size, { fullBleed: target.fullBleed });
  writeFileSync(join(OUT_DIR, target.file), encodePng(pixels, target.size));
  console.log(`wrote icons/${target.file} (${target.size}px)`);
}

const ICO_SIZES = [16, 32, 48, 256];
const ico = encodeIco(
  ICO_SIZES.map((size) => {
    const pixels = drawIcon(size, { fullBleed: false });
    return { size, body: size >= 256 ? encodePng(pixels, size) : encodeDib(pixels, size) };
  }),
);
writeFileSync(join(APP_DIR, "favicon.ico"), ico);
console.log(`wrote app/favicon.ico (${ICO_SIZES.join(", ")}px)`);
