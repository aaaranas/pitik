import { readFileSync } from "node:fs";

/**
 * WCAG contrast gate for the palette.
 *
 * The palette is read out of globals.css rather than duplicated here: a copy
 * would drift, and the point is to check what the app actually ships. An
 * earlier hand-picked draft of this palette failed a third of its pairs, which
 * is why the check exists at all.
 *
 * Run: pnpm check:contrast
 */
const CSS = process.argv[2] ?? "src/app/globals.css";

function readPalette(path) {
  const css = readFileSync(path, "utf8");
  const palette = {};
  for (const [, name, hex] of css.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    palette[name] = hex;
  }
  return palette;
}

const lin = (c) => {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const TEXT = 4.5;
const UI = 3;

/** Every pair the design actually puts on screen. */
function pairs() {
  const out = [];
  for (const fg of ["ink-900", "ink-800", "ink-600"]) {
    for (const bg of ["paper-50", "paper-200"]) out.push([fg, bg, TEXT]);
  }
  out.push(["ink-900", "paper-300", TEXT]); // a pressed or hovered card

  out.push(["paper-50", "brand", TEXT]); // the primary button, the home panel
  out.push(["paper-50", "brand-press", TEXT]);
  out.push(["brand", "paper-50", TEXT]); // links, the wordmark
  out.push(["brand", "paper-200", TEXT]); // icons on a card
  out.push(["ink-900", "brand-tint", TEXT]); // a chosen emoji

  // The poster tiles. `ui/tiles.tsx` holds these pairs.
  for (const hue of ["tomato", "tomato-press", "sun", "pink"]) out.push(["ink-900", hue, TEXT]);
  for (const hue of ["leaf", "ink-900"]) out.push(["paper-50", hue, TEXT]);
  out.push(["tomato", "paper-50", UI]); // the shutter disc

  out.push(["alert", "paper-50", TEXT]); // an error under a field
  out.push(["alert", "paper-200", TEXT]); // the same, inside a card
  out.push(["alert", "alert-tint", TEXT]); // the destructive button
  out.push(["paper-50", "alert", TEXT]); // an error toast
  out.push(["ok", "ok-tint", TEXT]);

  // Boundaries that are a control's only affordance.
  out.push(["edge-strong", "paper-50", UI]);
  out.push(["edge-strong", "paper-200", UI]); // a switch that is off, on a card

  // Dark ground: the photo viewer, the running booth, clips, toasts.
  out.push(["paper-50", "ink-800", TEXT]);
  out.push(["ink-400", "ink-900", TEXT]); // muted
  out.push(["brand-soft", "ink-900", UI]); // focus ring
  out.push(["alert-soft", "ink-900", UI]); // the recording lamp, a favourite
  return out;
}

const palette = readPalette(CSS);
let failed = 0;
let missing = 0;

for (const [fg, bg, min] of pairs()) {
  if (!palette[fg] || !palette[bg]) {
    console.log(`MISSING  ${!palette[fg] ? fg : bg} is not defined in ${CSS}`);
    missing++;
    continue;
  }
  const r = ratio(palette[fg], palette[bg]);
  const ok = r >= min;
  if (!ok) failed++;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${r.toFixed(2).padStart(5)}:1  (min ${min})  ${fg} on ${bg}`,
  );
}

const total = pairs().length;
console.log(`\n${total - failed - missing}/${total} pass`);

if (failed || missing) {
  console.error(`\nContrast check failed: ${failed} below minimum, ${missing} undefined.`);
  process.exit(1);
}
