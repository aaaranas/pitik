@AGENTS.md

# Pitik — engineering and product rules

Read `README.md` first for what the app is and how it is laid out. This file is
the set of decisions that are easy to undo by accident.

## The product in one paragraph

Pitik is a camera people open *during* a moment, not after it. Every design
choice serves that: the shutter is never more than one tap away, nothing blocks
a capture, and the app is useful with no account and no network. If a change
makes the first photo slower or more conditional, it is the wrong change.

## Non-negotiable

**The shutter must never silently do nothing.** Any path where a press can be
dropped is a bug, not an edge case. Two have already been fixed: capturing
before the roll record loaded, and capturing before the video decoded its first
frame (`videoWidth` is non-zero at `HAVE_METADATA`, which is *before* there are
pixels — see `isFrameReady`). Both are covered by tests. If a press cannot be
served immediately, wait for it to become servable; if it truly fails, say so.

**IndexedDB is the source of truth.** A photo exists the moment the shutter
fires, with no account and no network. The server mirrors and delivers other
people's contributions; it never originates, and **nothing it says may delete or
overwrite a local photo**. The three merge invariants in `lib/sync/merge.ts` are
what enforce that — they are pure functions with tests, and they are not to be
relaxed to make a sync case simpler.

**A photograph never creates a roll.** Camera Mode files into the camera
library and the booth into the booth library; a roll is something the user
deliberately starts. Libraries are real roll records with `kind: "library"`,
hidden from `listRolls()` — never sentinel ids, which would break foreign keys
and sync. If you add a third kind of shooting, give it a library rather than
inventing a session on the user's behalf.

**No feature may require an account.** Auth gates exactly three things:
accounts, backup, shared rolls. Everything else works signed out, and
`isSupabaseConfigured() === false` is a fully supported mode, not a broken
install.

**No fake features.** Every switch in Settings is wired. Every capability shown
in the camera has been checked against the actual device. A control that cannot
work is not rendered — that is why `CameraCapabilities` exists.

**No third-party requests.** No analytics, no trackers, no remote fonts at
runtime, no AI services. There is an end-to-end test asserting this; if you add
a dependency that phones home, that test will fail and it is right.

## Typography

One family does the whole interface. All faces are self-hosted through
`next/font` and declared once in `layout.tsx`:

- `font-sans` (Onest) is headings, controls, body copy, the letters of the
  name and everything the user typed. Hierarchy comes from size and weight, never from a
  second family. Tracking tightens as size grows, from about `-0.015em` on a card
  title to `-0.06em` on a page heading. Headings are big and 800. Sentence case; no tracked capitals.
- `font-mono` (DM Mono) is lettering on the camera (`.marking`), and codes people
  read out to each other. It is not a decoration for labels elsewhere.
- `font-display` (Archivo) is the maker's name on the camera and one of the
  booth's caption faces. Do not set interface headings in it.

Three further faces — Cormorant Garamond, Caveat and Dancing Script — exist
for the booth strip caption. Caveat is also the handwriting on the back of a photo. `strip-editor.tsx` deliberately renders each face
picker's label in its own face, which is half of why they load at all: a
caption-only face downloads lazily and needs a real consumer to trigger that
fetch. `exportStrip` then forces the chosen face to load again before drawing,
because canvas falls back to a generic for an unloaded face and reports nothing.
Each face also carries a size multiplier, because these faces set at very
different x-heights and a caption would otherwise shrink just by being restyled.

next/font hashes its family names, so it publishes them as `--font-*-face` and
the Tailwind theme keys point at those. Keep the two names distinct — a
self-referential custom property silently resolves to nothing. Canvas cannot
read a CSS variable at all, so `compositor.ts` resolves the stack off the
document and falls back to generics in workers and tests.

**Text has a floor of `--text-micro` (11px).** Only the navigation and the
camera's own lettering sit on it.

## Surfaces

The app is a poster: flat squares of strong colour, photographs cut to simple
shapes, big plain type. **Everything is a square or a circle.** Panels, sheets,
fields and tabs have square corners; buttons, choices and switches are round.
Nothing is rounded in between, and nothing has a gradient or a border for looks.

`ui/tiles.tsx` is the kit:

- `HUES` pairs each colour with the one text colour that is legible on it. Take
  the pair, never a background alone. `hueAt(index)` deals them out so that
  neighbours in a grid differ.
- `SHAPES` are what a photograph is cut to: square, circle, arch, corner, heel.
  Only on a cover or on the home wall. Where someone has come to look at a
  photograph — a grid, the viewer — it is whole.
- `ShapeStrip` is the picture on a screen that has none of its own: empty
  shelves, 404, offline, join.

Tiles meet edge to edge, with no gap. `.card` is the plain panel for reading and
settings, and `Section` with a `hue` puts its title on a band of colour joined to
one. On a card, a control that is itself `paper-200` disappears: give it
`bg-paper-50`. `.meta`, `.field` and `.print` (a booth strip, which is a real
print and keeps its shadow) are as they sound. `shadow-float` is for a toast or
the update prompt, which really are above the page.

**Home is one wall of tiles.** The name is spelled through it and the latest
photographs fill the gaps. It is three across on a phone and six on a wide
window from the same order, and the name must read in both, so a tile cannot be
added or taken out of the first two wide rows without checking. Empty gaps are
shapes, so an empty app is a finished picture. A disposable roll that is still
developing never shows a photograph on it, in the booth picker's layouts, or beside
the shutter:
`isDeveloping` in `lib/db/types.ts` is the one test for that.

A roll's cover style is the shape its photograph is cut to (`COVER_SHAPE`). The
names stored in the database are older than the shapes and must not change.

## Hardware

**The camera is a real object; everything else is flat.** The camera screen, and
the glass around the booth's viewfinder, are drawn with material and light. No
part of that kit belongs on any other screen, and the flat interface does not
belong on the camera body.

- One light, above and slightly left. Raised parts are bright on top and cast
  down; recessed parts are dark on top and catch `--lip` on their lower edge.
- The kit is at the end of `globals.css`: `.body-shell` with `.body-metal` /
  `.body-plastic`, `.panel-glass`, `.readout`, `.key` (+ `.key-led`), `.drum`,
  `.release-ring` / `.release-cap`, and `.marking` for printed lettering.
- The parts are pictures in `src/assets/hardware`, rendered from modelled surfaces by
  `scripts/render-hardware.py` (Python, numpy, Pillow). Change the model and render
  again; do not retouch a picture or go back to drawing metal with gradients. CSS does
  only the shape of the body and the broad light over it, from the same direction.
- Keys and the bezel are cut in nine to fit any size. `.key` keeps a plain colour
  under its picture, which hides the joins and shows until the picture loads.
- `sw.js` reads the stylesheet for those pictures, or the camera would be bare offline.
- It is static paint. No blend mode, filter or animation may cover the
  viewfinder: it would be recomposited with every video frame.
- Sheen goes on the glass *around* the picture, never over it. A reflection on
  the preview is a preview that does not match the photograph.

## Layout

Screens are assembled from `components/ui`, not hand-rolled:

- `page.tsx` — `Page`, `PageHeader`, `Section`, `EmptyState`, `StatusPage`
  (anything with one thing to say: 404, offline, join), `ButtonLink`.
- `tabs.tsx` for shelves, `controls.tsx` for `Choice` (pick one, or on/off in a
  row) and `SwitchRow` (a setting). These carry the ARIA and keyboard behaviour;
  a lookalike `<button>` will not.
- `button-variants.ts` is separate from `button.tsx` so server components can
  style a link. A function exported from a `"use client"` file cannot be called
  on the server.

Three layout variants live in `globals.css`: `rail:` (navigation down the side),
`wide:` (controls beside the viewfinder rather than under it) and `tall:` (room
for ornament). A phone on its side is `rail` and `wide` but not `tall`; check 740x360
as well as desktop, and 320px as well as a Pixel.

**Nothing may cover the shutter.** Toasts come in at the top and ignore touch, and
the update prompt stays away from immersive routes (`lib/routes.ts`). Both used
to sit exactly where the next press lands.

## Colour

`paper` is the ground (50 page, 200 card, 300 hover and dividers) and `ink` is
text (900, 800, and 600 for muted). `tomato`, `brand` (blue), `sun`, `leaf` and
`pink` are the poster colours.

- **On a control, tomato means the camera.** It is the shutter in the navigation
  and `variant="shutter"`: anything that opens the camera or starts a shoot.
  Every other action is `variant="primary"`, blue. As a tile, any colour is just
  a colour.
- Text on tomato, sun and pink is ink. White on tomato is under 4.5:1.
- `alert` is a failure or a deletion, `ok` a confirmation. Their `-tint` is the
  ground for that same text. `alert-soft` is the heart and the recording lamp.
  Do not use tomato for an error.
- `ink-400` is for dark grounds and disabled states only; it does not clear
  4.5:1 on paper.
- A boundary that is a control's only affordance uses `edge-strong`, not
  `paper-300`, which is a decorative divider and does not clear 3:1.

`scripts/check-contrast.mjs` reads the values out of `globals.css` and runs inside
`pnpm check`. If you put a new pair on screen, add it there.

The camera's power lamp sits on black glass, so lit means bright. Text on a body
uses that body's own `ink`, because some bodies are black. Both are enforced by
`tests/unit/camera-bodies.test.ts`.

Two surfaces are deliberately dark: the photo viewer (a photograph is judged
against neutral) and the running booth (a bright screen during a countdown blinds
the room). There, body text is `paper-50`, muted is `ink-400`, and focus rings
take `brand-soft`. This applies in `capture-viewer.tsx`, `booth-runner.tsx`,
`clip-dialog.tsx`, and `PermissionGate` with `tone="dark"`.

**`variant="primary"` sinks into a dark ground** — use `shutter` or `soft` there.

## Identity

The mark is four tiles off the poster: a pink corner on blue, a plain sun, a paper
arch on leaf, and the tomato shutter on ink. It is drawn twice and both must move
together: `markAt` in `scripts/generate-icons.mjs` for the installed icon, and
`shell/wordmark.tsx` as SVG for the app.

- **The icon script reads its colours out of `globals.css`.** Do not put hexes
  back in it. It held its own copies once and the icons stayed a whole palette
  behind the app for weeks, because no gate could see them.
- **Changing the mark means bumping the number in `VERSION` in `public/sw.js`.** Icon
  filenames are not content-hashed and `/icons/` is served cache-first, so an
  installed app keeps the old mark until its cache key changes.
- The tiles run to the edge in the maskable and apple-touch icons. A mask may crop
  a fifth off each side, and the shutter sits inside what is left.
- On the home wall the name is lowercase letters in tiles. In sentences it is
  still Pitik.

## Filters

- Filters are **data**. Add presets to `src/lib/filters/presets.ts`; never put
  grading maths in a component.
- Preview (`css.ts`) and export (`canvas.ts`) consume the same `Adjustments`
  object and must obey the same order of operations. Where CSS cannot express an
  effect, the preview **understates** it — the saved photo may exceed the
  preview, never disappoint it.
- Any change to the maths: run `/dev/render-check` and look at it. The unit
  tests catch monotonicity, range, and preset distinctiveness; they cannot tell
  you a grade has become ugly.
- Names describe a feeling or a process, never a brand. Nothing is named after
  another company's product or film stock.
- Skin tone is the judgement criterion. A grade that wrecks midtones is rejected
  regardless of how good the landscape test looks.

- **Film wear is not a grade.** Leaks, dust and scratches (`wear.ts`) are drawn per
  shot from its seed, because a flaw that repeats is an overlay. A preset opts in
  with `wear`; a disposable roll adds it whatever camera is shooting. Leaks stop at
  a third of the frame and hairs stay near the sides: faces are in the middle.
- **Safari has no `ctx.filter`.** Anything drawn with it needs a second way to happen,
  or iPhones silently lose it. `applyBloom` is the pattern.

## Camera Mode

- The screen is a camera body, edge to edge. Controls live inside the moulding
  as slots; nothing floats underneath it.
- Every body on the dial is its own material (`bodies.ts`), not a shared shell
  with a colour swapped in — finish, colour, lamp and ink are all per-model.
- The dial selects whatever comes to rest under its mark, but only after a hand
  has turned it. Its own smooth scrolling must never count as a choice.
- The body carries on into the browser's bars (`useSystemBars`).
- **The model dial is the only look control.** Do not reintroduce a filter tray
  here — two controls for one property will disagree, and a camera is not a
  filter stacked on another filter.
- **No aspect-ratio control.** The camera shoots the sensor's framing and the
  viewfinder is shaped from `frameAspect`, so preview and photograph match. A
  preview cropped differently from the capture is a lie.
- A model may produce a *print* rather than a bare frame (`CameraBody.print`).
  Polaroid is a white border with a chin; a grade alone does not make one. The
  print keeps the sensor framing — cropping it would make one camera quietly
  throw pixels away and break the preview/capture match.
- The camera opens on arrival (`autoStart`). A browser that cannot open one must
  land on the error state, never on a spinner that never resolves.
- **Holding the shutter is a burst, and still one photograph.** The press takes its photo
  like any other; `lib/camera/burst.ts` adds what followed as `Capture.motion`. It counts
  once on a disposable roll. Grading waits for the finger to lift, because it blocks the
  frames a burst needs, and everything about the burst fails by coming back empty.
- **A double exposure never loses the first shot.** It is held in memory, so turning
  the mode off, leaving, or sending the page to the background saves it as an
  ordinary photo. The first and second press are claimed before anything is awaited,
  or two quick presses would both be the first.
- Flash is one control that does whichever flash exists: the torch where the
  track reports one, the screen otherwise. Never render both.
- A screen flash must give the sensor time to meter (`SCREEN_FLASH_SETTLE_MS`).
  Firing immediately yields the dark exposure with the light arriving too late.
- 0.5x is a separate camera module, not `zoom: 0.5`. Detect it by device label
  (`findUltraWide`) and hide the control when there is none — most phones and
  every laptop.
- Body furniture is scenery: `aria-hidden`, no button semantics. Anything on the
  readout must be a real value.
- Zero-padded camera-back numerals read as gibberish to a screen reader. State
  the count plainly in an `sr-only` companion.

## Booth

- Templates are geometry. Positions are **computed** by the grid builder, not
  typed out, so padding changes cannot drift a layout apart.
- The compositor must stay template-agnostic. If it needs to know a template's
  id to render it correctly, the template model is missing a field.
- **The strip and the clip match the preview.** All three take one `mirrored`
  value. The recorder films the raw stream, so its clip starts out the other way
  round and the re-encode turns it (`MotionAttachment.flip` marks one that still
  needs turning). Saving either unmirrored was tried, and people read it as a bug:
  the picture had flipped between posing and printing.
- Every new template must pass the layout tests (inside canvas, no overlap, slot
  count matches shots, caption below the photos).

## React

ESLint's React Compiler rules are **correctness requirements**, not style. In
practice this means:

- No `setState` synchronously in an effect body. Put the work in an async
  callback or a timer callback — see `useQuery` and the self-timer.
- No reading or writing `ref.current` during render.
- No impure calls during render. `Date.now()` goes through `useMinute()`;
  browser capability checks go through `useCapability()`. Both are
  `useSyncExternalStore` so the value is stable within a render and hydration
  cannot mismatch.
- Destructure hook results before using them in dependency arrays; optional
  chaining in a dep list defeats memoisation.

## Booth clips

- Recording is **never** allowed to affect the shoot. Every function in
  `lib/camera/motion.ts` fails by returning null, never by throwing into the
  capture path. A browser that cannot record still runs the sequence and still
  composes the strip.
- If the device cannot record, **no clip control is rendered**. Same rule as
  every other capability.
- A recorder must not outlive its session: cancelled on unmount, on retake, and
  when leaving mid-sequence.
- Clips carry sound, but the microphone is requested **only** when a booth
  session starts. Never widen the camera's own `getUserMedia` to include audio:
  taking a photograph must not cost a mic prompt.
- The recorder owns the microphone tracks it opened and must stop them; the
  camera's video tracks belong to `useCamera` and must be left alone.
- MP4 is preferred over WebM on purpose — a clip that will not open on the
  recipient's phone is a broken feature. Don't reorder for file size.
- **A clip is the strip, moving.** The footage plays in every well that has not been
  shot yet, and each freezes into its photograph at its mark. `createStripPainter`
  draws it over the output of `composeStrip`, so it cannot disagree with the print,
  and the same painter serves the live view in the editor and the exported file.
- The footage wears the look too. `lib/filters/live.ts` does the pipeline's colour work on
  the graphics chip, with the same lookup tables. If you change `applyColourPipeline` or
  the vignette, change the shader with it. Browsers allow few graphics contexts, so
  whatever makes a painter must `dispose` it. The recording itself stays ungraded.
- Retaking one shot replaces its photograph and nothing else: the strip's finishing is held
  in `booth-runner.tsx` for that reason, and the clip keeps the first go.
- **Party mode asks a guest nothing.** It saves each strip as it appears and resets itself.
  Making the clip stops when the next group starts, so it never competes with their shoot.
- The 1.5x speed-up is **baked into the file**, never left to the player. A clip
  is shared far more often than it is watched in-app, and a player setting does
  not travel with the file. `MotionAttachment.speed` records what the frames
  already carry; the player multiplies up only what is missing, so a clip whose
  re-encode failed still *looks* right in-app.
- The re-encode is real-time work. It restarts when the strip's style changes, and
  saving never waits for it: the strip is stored with the plain recording and
  `setStripMotion` swaps the finished clip in from behind the next screen. Always
  fall back to the original. A clip that was cut short counts as failed.
- On iOS `AudioContext.resume()` can stay pending for ever. Never await it bare.
- Anything stored must stay reachable. A clip the user can save but never get
  back out is worse than no clip.

## Notes and saving

- `Capture.note` is the back of a photograph. It stays on this device: the server has no
  column for it, and it is never burned in or shared with the picture. It does go into the
  zip of a roll. Bursts are not synced either, for the same reasons as booth clips.
- `updateCapture` is one transaction. A burst, a note and an upload can finish together.
- Saving a whole roll uses the share sheet on a touch screen, since that is the way into a
  phone's photo library, and one zip otherwise (`lib/zip.ts`, no compression, no library).

## Posters

`lib/roll/poster.ts` turns a roll into one picture. `layoutPoster` is pure and tested:
every variant covers the sheet exactly once and never repeats a photograph. Colours
are read off the page, so do not put hexes in it. Photographs are decoded one at a
time and closed at once. A roll that is still developing cannot make one.

## Performance

The capture pipeline runs on the main thread, so pixel count is the budget.

- The sensor is asked for **1920x1080, never 4K**. Raising it multiplies the
  cost of every preview frame *and* every capture; 4K measured at ~3s per photo
  against ~0.9s at 1080p. Measure before changing it.
- `DEFAULT_MAX_DIMENSION` must not exceed what the stream delivers — upscaling
  past the sensor costs the whole pipeline proportionally and adds no detail.
- Booth frames are graded at a lower ceiling again: they land in slots a few
  hundred pixels wide, and the cost shows up as a freeze between shots.
- The live preview must not run JavaScript per frame. Blended overlay layers are
  GPU work on every paint, so keep them few — grain is deliberately export-only.

## Production

- `next.config.ts` sends the Content-Security-Policy. `connect-src` allows this
  origin and the configured Supabase project, nothing else. If a feature needs
  another origin there, it is a third-party request and the rule above applies.
- The service worker is registered as `/sw.js?v=<build id>`, so every deploy is a
  new worker and installed apps are offered it. Its hand-set `VERSION` number is
  for unhashed files only — the icons.
- iPhones never offer to install, so `pwa/install-tip.tsx` explains it, there only and
  until it is done. `lib/platform.ts` decides who sees it.
- `SHELL_PAGES` in `sw.js` is the promise that a screen opens offline without ever
  having been visited. A new top-level screen belongs in it.
- Redirect targets from a URL go through `safeNextPath`. Never pass a query
  parameter to `redirect` directly, and never render one as interface copy.
- `overrides` in `pnpm-workspace.yaml` are security floors, each with a reason to
  leave. CI fails on a high-severity production advisory.

## Memory

A camera app leaks megabytes per mistake.

- `createObjectURL` is called **only** by `useObjectUrl` / `useObjectUrls`.
- Every `ImageBitmap` is `close()`d, including on unmount and on retake.
- The camera stream is released on unmount and when the page is hidden.
- Full-resolution work happens once per photo, never per frame.

## Testing

- `pnpm check` must pass before anything is considered done.
- On a machine that ships its own Chromium, set `PITIK_CHROMIUM_PATH` rather than
  downloading another.
- Unit tests target pure logic — colour maths, geometry, the repository,
  formatting. They run against a real IndexedDB (`fake-indexeddb`), not a mock.
- E2E runs against a **production build** with Chromium's synthetic camera, so
  the real capture path executes. Do not mock the camera to make a test pass.
- Tests must be deterministic. Two records created in the same millisecond tie;
  pass explicit timestamps rather than relying on ordering.
- Playwright can click a server-rendered button before hydration. Navigate with
  the `open()` helper, which waits for React to take over.

## Writing

Interface copy is plain, warm, and specific. Errors state what happened in one
sentence and offer the single thing the user can try. Empty states carry the
product's promise rather than apologising. Never use a technical term where a
human one exists — "That frame didn't save", not "Capture pipeline error".

## Quality gates

```bash
pnpm lint && pnpm typecheck && pnpm check:contrast && pnpm test && pnpm build
# or
pnpm check
```
