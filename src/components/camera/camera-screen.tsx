"use client";

import {
  CalendarClock,
  ChevronLeft,
  Grid3x3,
  Layers2,
  Lock,
  ImageDown,
  RefreshCcw,
  SlidersHorizontal,
  Timer,
  X,
  Zap,
  ZapOff,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CameraBodySurface } from "./camera-body";
import { DigicamShell } from "./digicam-shell";
import { FilteredPreview } from "./filtered-preview";
import { FocusReticle, type FocusPoint } from "./focus-reticle";
import { GridOverlay, LevelIndicator } from "./grid-overlay";
import { PermissionGate } from "./permission-gate";
import { ProfileDial } from "./profile-dial";
import { ShutterButton, ShutterFlash } from "./shutter-button";
import { useSession } from "@/components/providers/session-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useCamera } from "@/hooks/use-camera";
import { useCapability, useMinute } from "@/hooks/use-now";
import { useObjectUrl } from "@/hooks/use-object-url";
import { useSystemBars } from "@/hooks/use-system-bars";
import { useSettings } from "@/hooks/use-store";
import { useDeviceRoll } from "@/hooks/use-tilt";
import { DEFAULT_MODEL_ID, getCameraBody } from "@/lib/camera/bodies";
import { captureFrame, importFiles } from "@/lib/camera/capture";
import { encodeBurst, shootBurst } from "@/lib/camera/burst";
import { blendExposures, takeExposure } from "@/lib/camera/double-exposure";
import { isMotionSupported } from "@/lib/camera/motion";
import { waitForFrame } from "@/lib/camera/service";
import { updateCapture } from "@/lib/db/repo";
import { type Capture, isDeveloping, type Roll } from "@/lib/db/types";
import { playShutter, primeAudio, vibrate } from "@/lib/feedback";
import { composeAdjustments, getFilter, listFiltersForProfile } from "@/lib/filters/registry";
import { cn } from "@/lib/utils";

/**
 * Camera Mode.
 *
 * The whole screen is one instrument: a compact camera body, edge to edge, with
 * the shutter moulded into it rather than sitting underneath as a web button.
 *
 * Three decisions shape this screen:
 *
 *  - **The dial is the only look control.** Each entry is a different camera,
 *    and a camera is not a filter you layer on top of another one — so there is
 *    no separate filter tray to disagree with it.
 *  - **No aspect ratios.** The camera shoots the sensor's own framing, and the
 *    viewfinder is shaped to match, so what is on screen is the photograph.
 *  - **Rapid shooting.** Tapping the shutter snapshots the frame to an
 *    ImageBitmap immediately and hands grading and encoding off asynchronously,
 *    so the next tap never waits on the last photo's JPEG.
 */

/**
 * What is printed on the body: maker then model, the way it is moulded into a
 * real camera. A grade with no maker prints its name alone.
 */
function modelPlate(filterId: string): string {
  const filter = getFilter(filterId);
  return filter.maker ? `${filter.maker} ${filter.name}` : filter.name;
}

/** Film wear on a disposable roll, whichever camera is shooting into it. */
const DISPOSABLE_WEAR = 0.7;

const TIMER_OPTIONS = [0, 3, 10] as const;

/** The neutral body underneath the model. */
const NEUTRAL_PROFILE_ID = "everyday";

/**
 * How long the screen stays white before the shutter fires.
 *
 * The sensor needs a moment to meter for the new light. Firing immediately
 * gives you the dark exposure with a white flash that arrived too late to
 * help.
 */
const SCREEN_FLASH_SETTLE_MS = 260;

export function CameraScreen({
  roll,
  onLeaveRoll,
  captureCount,
  lastCapture,
}: {
  roll: Roll | null;
  onLeaveRoll: () => void;
  captureCount: number;
  lastCapture: Capture | null;
}) {
  const camera = useCamera({ initialFacing: "user", autoStart: true });
  // Destructured so the memoised callbacks below depend on stable identities
  // rather than on the controller object, which changes every render.
  const { videoRef, attachVideo, focusAt: focusCameraAt, frameAspect } = camera;
  const { settings, update } = useSettings();
  const { destinationFor } = useSession();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [modelId, setModelId] = useState(DEFAULT_MODEL_ID);
  const [timer, setTimer] = useState<number>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flashKey, setFlashKey] = useState(0);
  const [focusPoint, setFocusPoint] = useState<FocusPoint | null>(null);
  const [busy, setBusy] = useState(false);
  const [levelOn, setLevelOn] = useState(false);
  /** True while the screen is lighting the subject, just before a capture. */
  const [flashing, setFlashing] = useState(false);

  /** The shutter is being held and frames are going into a clip. */
  const [bursting, setBursting] = useState(false);
  const canRecord = useCapability(isMotionSupported, false);

  /** Whether the next two presses share one frame. */
  const [doubleOn, setDoubleOn] = useState(false);
  /** The first of the two, shown faintly until the second is taken. */
  const [firstExposure, setFirstExposure] = useState<ImageBitmap | null>(null);
  /**
   * The same, for code that runs between renders. A second press can land before
   * the first has finished being read off the sensor, so it is held as a promise
   * and claimed the instant the shutter is pressed.
   */
  const exposureRef = useRef<Promise<ImageBitmap | null> | null>(null);

  /** The bodies on the dial: one entry per camera model. */
  const models = useMemo(() => listFiltersForProfile("digicam"), []);
  /** Falls back to a real model if a stored id no longer names one. */
  const activeModelId = models.some((model) => model.id === modelId)
    ? modelId
    : DEFAULT_MODEL_ID;

  const shellBody = getCameraBody(activeModelId).body;
  useSystemBars(shellBody[0], shellBody[2]);

  const deviceRoll = useDeviceRoll(levelOn);
  const rollId = roll?.id ?? null;

  // Hydrate from saved preferences exactly once — after that the screen owns
  // its own state so changing a setting mid-shoot isn't clobbered.
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (!settings || hydratedRef.current) return;
    hydratedRef.current = true;
    setModelId(settings.defaultFilterId);
  }, [settings]);

  const adjustments = useMemo(
    // No profile layer: the model *is* the look, and stacking a body grade on
    // top would double the sharpening and contrast the models already carry.
    () => composeAdjustments({ profileId: NEUTRAL_PROFILE_ID, filterId: activeModelId }),
    [activeModelId],
  );

  // Read out of the settings record once. Optional chaining inside a callback's
  // dependency list defeats memoisation, and these are read on every capture.
  const soundOn = settings?.shutterSound !== false;
  const hapticsOn = settings?.haptics !== false;
  const gridOn = settings?.gridOverlay ?? false;
  const livePreview = settings?.livePreview !== false;
  const dateStamp = settings?.dateStamp ?? false;
  const screenFlash = settings?.screenFlash ?? false;

  const mirrored = camera.facing === "user" && (settings?.mirrorSelfie ?? true);

  /**
   * Which kind of flash this camera can actually give you.
   *
   * The rear camera has a real lamp where the hardware exposes one; the front
   * camera only has the display. One control, doing whichever of the two is
   * genuinely possible.
   */
  const hasTorch = camera.capabilities?.torch ?? false;
  const usingScreenFlash = !hasTorch && camera.facing === "user" && screenFlash;
  const flashOn = hasTorch ? camera.torch : screenFlash;
  const now = useMinute();
  /** A disposable is a promise not to look, and that includes the last shot. */
  const developing = roll ? isDeveloping(roll, now) : false;
  const lastThumbUrl = useObjectUrl(developing ? null : (lastCapture?.thumb ?? null));

  /** True only when the user deliberately started a named roll. */
  const shootingIntoRoll = Boolean(roll && roll.kind !== "library");
  const shotsLeft =
    roll?.mode === "disposable" && roll.shotLimit ? roll.shotLimit - captureCount : null;
  const disposable = roll?.mode === "disposable";
  /** Each of the others already means something by a press. */
  const burstReady = canRecord && timer === 0 && !doubleOn && !usingScreenFlash;
  const rollFull = shotsLeft !== null && shotsLeft <= 0;

  // -------------------------------------------------------------- capture

  /** Grades and files one frame, wherever photographs are going right now. */
  const develop = useCallback(
    async (source: CanvasImageSource, mirror: boolean) => {
      // Resolved here, after the frame is safely in hand: the named roll if one is
      // active, otherwise the camera library.
      const targetRollId = await destinationFor("camera");
      return captureFrame({
        source,
        rollId: targetRollId,
        filterId: activeModelId,
        profileId: NEUTRAL_PROFILE_ID,
        // The sensor's own framing. No crop, because there is no ratio to
        // choose — the camera shoots what it sees.
        aspect: "original",
        mirrored: mirror,
        timestamp: dateStamp,
        wear: disposable ? DISPOSABLE_WEAR : 0,
      });
    },
    [activeModelId, dateStamp, destinationFor, disposable],
  );

  /**
   * Keeps a first exposure whose second never came, as an ordinary photograph.
   * Someone pressed the shutter for it. It is not thrown away because they changed
   * their mind about the next one.
   */
  const keepFirstExposure = useCallback(async () => {
    const pending = exposureRef.current;
    if (!pending) return;
    exposureRef.current = null;
    setFirstExposure(null);
    const first = await pending;
    if (!first) return;
    try {
      await develop(first, false);
    } catch {
      toast("That frame didn't save.", { tone: "error" });
    } finally {
      first.close();
    }
  }, [develop, toast]);

  const keepFirstRef = useRef(keepFirstExposure);
  useEffect(() => {
    keepFirstRef.current = keepFirstExposure;
  }, [keepFirstExposure]);
  useEffect(() => {
    // A page in the background may never come back, so it counts as leaving.
    const keep = () => void keepFirstRef.current();
    const onVisibility = () => {
      if (document.hidden) keep();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      keep();
    };
  }, []);

  const doCapture = useCallback(async (released?: Promise<void>) => {
    const video = videoRef.current;
    if (!video) return;

    // Feedback first, work second: the click must land on the press, not after
    // the encode. This is most of what makes the shutter feel physical.
    setFlashKey((key) => key + 1);
    if (soundOn) playShutter();
    if (hapticsOn) vibrate("shutter");

    // Claimed before anything is awaited, so two quick presses cannot both be the
    // first, or both be the second.
    const isFirst = doubleOn && !exposureRef.current;
    const pendingFirst = doubleOn ? exposureRef.current : null;
    let handOver: (frame: ImageBitmap | null) => void = () => undefined;
    if (isFirst) {
      exposureRef.current = new Promise((resolve) => {
        handOver = resolve;
      });
    } else if (pendingFirst) {
      exposureRef.current = null;
      setDoubleOn(false);
    }
    const claimed = exposureRef.current;

    let bitmap: ImageBitmap | null = null;
    let first: ImageBitmap | null = null;
    try {
      setBusy(true);

      // Front cameras have no lamp. Blanking the screen white lights the
      // subject, but only if the sensor is given time to meter for it.
      if (usingScreenFlash) {
        setFlashing(true);
        await new Promise((resolve) => setTimeout(resolve, SCREEN_FLASH_SETTLE_MS));
      }

      // A press in the moment before the first frame decodes must still produce
      // a photo, so wait for one rather than quietly doing nothing.
      if (!(await waitForFrame(video))) {
        throw new Error("The camera didn't send a frame in time.");
      }
      if (isFirst) {
        const frame = await takeExposure(video, mirrored);
        handOver(frame);
        // Unless it has already been used, by a second press or by leaving.
        if (exposureRef.current === claimed) setFirstExposure(frame);
        return;
      }
      if (pendingFirst) {
        bitmap = await takeExposure(video, mirrored);
        first = await pendingFirst;
        setFirstExposure(null);
        // A first exposure that failed has said so. This one is still a photo.
        await develop(first ? blendExposures(first, bitmap) : bitmap, false);
        return;
      }

      // Snapshot now, grade later — this is what unblocks rapid shooting.
      bitmap = await createImageBitmap(video);
      // Grading holds everything up, so it waits for the finger to lift. For a tap
      // that is no time at all.
      const burst =
        released && burstReady
          ? await shootBurst(video, released, mirrored, () => {
              setBursting(true);
              if (hapticsOn) vibrate("tick");
            })
          : [];
      setBursting(false);
      const capture = await develop(bitmap, mirrored);
      if (burst.length) {
        void encodeBurst(burst, adjustments).then((motion) =>
          motion ? updateCapture(capture.id, { motion }) : undefined,
        );
      }
    } catch (error) {
      if (isFirst) {
        handOver(null);
        if (exposureRef.current === claimed) exposureRef.current = null;
      }
      toast("That frame didn't save.", {
        detail: error instanceof Error ? error.message : undefined,
        tone: "error",
      });
      if (hapticsOn) vibrate("error");
    } finally {
      bitmap?.close();
      first?.close();
      setFlashing(false);
      setBusy(false);
    }
  }, [
    adjustments,
    burstReady,
    develop,
    doubleOn,
    hapticsOn,
    mirrored,
    soundOn,
    toast,
    usingScreenFlash,
    videoRef,
  ]);

  const onShutter = useCallback((released?: Promise<void>) => {
    primeAudio();
    if (rollFull) {
      toast("This roll is finished.", { detail: "Develop it to see your photos." });
      return;
    }
    if (timer === 0) {
      void doCapture(released);
      return;
    }
    setCountdown(timer);
  }, [doCapture, rollFull, timer, toast]);

  // Self-timer. Each tick schedules the next and fires the shutter on the last,
  // so state transitions happen in the timer callback rather than the effect.
  useEffect(() => {
    if (countdown === null) return;
    if (hapticsOn) vibrate("tick");

    const handle = window.setTimeout(() => {
      if (countdown <= 1) {
        setCountdown(null);
        void doCapture();
      } else {
        setCountdown(countdown - 1);
      }
    }, 1000);
    return () => window.clearTimeout(handle);
  }, [countdown, doCapture, hapticsOn]);

  // ------------------------------------------------------------- controls

  const onViewfinderTap = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const bounds = event.currentTarget.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width;
      const y = (event.clientY - bounds.top) / bounds.height;
      setFocusPoint({ x, y, id: Date.now() });
      // Undo the preview mirror before handing coordinates to the sensor —
      // otherwise tapping the left of a selfie focuses on the right.
      void focusCameraAt(mirrored ? 1 - x : x, y);
    },
    [focusCameraAt, mirrored],
  );

  const onPickFiles = useCallback(
    async (files: FileList | null) => {
      if (!files?.length) return;
      setBusy(true);
      try {
        const { captures, failures } = await importFiles({
          files,
          rollId: await destinationFor("camera"),
          filterId: activeModelId,
          profileId: NEUTRAL_PROFILE_ID,
          aspect: "original",
        });
        if (captures.length) {
          toast(`Added ${captures.length} photo${captures.length === 1 ? "" : "s"}.`, {
            tone: "success",
          });
        }
        if (failures.length) {
          toast(`${failures.length} file${failures.length === 1 ? "" : "s"} couldn't be read.`, {
            detail: failures[0].reason,
            tone: "error",
          });
        }
      } finally {
        setBusy(false);
      }
    },
    [activeModelId, destinationFor, toast],
  );

  const cycleTimer = () => {
    setTimer(TIMER_OPTIONS[(TIMER_OPTIONS.indexOf(timer as 0) + 1) % TIMER_OPTIONS.length]);
  };

  const live = camera.status === "ready";

  const header = (
    <>
      <Link
        href={shootingIntoRoll && rollId ? `/rolls/${rollId}` : "/rolls?tab=camera"}
        className="key key-round grid size-11 place-items-center rounded-full"
        aria-label="Leave the camera"
      >
        <ChevronLeft className="size-5" />
      </Link>

      <div className="min-w-0 flex-1 text-center">
        <p className="flex items-center justify-center gap-1 truncate engraved text-[0.9375rem] font-semibold">
          {shootingIntoRoll ? (
            <>
              <span className="truncate">
                {roll?.emoji ? `${roll.emoji} ` : ""}
                {roll?.title}
              </span>
              {/* A roll you started should be one you can step out of, or every
                  later photo silently joins a session that ended. */}
              <button
                type="button"
                onClick={onLeaveRoll}
                aria-label="Stop shooting into this roll"
                className="grid size-9 shrink-0 place-items-center rounded-pill transition hover:bg-black/10"
              >
                <X className="size-4" />
              </button>
            </>
          ) : (
            <span className="truncate">Camera</span>
          )}
        </p>
      </div>

      <button
        type="button"
        onClick={() => {
          if (hasTorch) void camera.toggleTorch();
          else void update({ screenFlash: !screenFlash });
        }}
        // Only truly unavailable on a rear camera with no lamp: the front one
        // can always light you with the screen.
        disabled={!hasTorch && camera.facing !== "user"}
        aria-pressed={flashOn}
        aria-label={
          hasTorch
            ? flashOn
              ? "Turn off the light"
              : "Turn on the light"
            : flashOn
              ? "Turn off the screen flash"
              : "Turn on the screen flash"
        }
        className={cn(
          "key key-round grid size-11 place-items-center rounded-full",
          flashOn && "text-[#ffb54a]",
        )}
      >
        {flashOn ? <Zap className="size-5" /> : <ZapOff className="size-5" />}
      </button>
    </>
  );

  const tools = (
    <>
      {/* Labelled, not just a glyph: "does this add the date?" is not a question
          an icon on its own can answer. */}
      <ToolButton
        label={dateStamp ? "Date stamp on" : "Date stamp off"}
        onClick={() => void update({ dateStamp: !dateStamp })}
        active={dateStamp}
      >
        <CalendarClock className="size-4" aria-hidden />
        <span>Date</span>
      </ToolButton>

      <ToolButton
        label={timer === 0 ? "Self-timer off" : `Self-timer: ${timer} seconds`}
        onClick={cycleTimer}
        active={timer > 0}
      >
        <Timer className="size-4" aria-hidden />
        {timer > 0 ? <span className="tabular-nums">{timer}s</span> : null}
      </ToolButton>

      <ToolButton
        label={doubleOn ? "Double exposure on" : "Double exposure off"}
        onClick={() => {
          // Turned off half way, what was taken is kept.
          if (doubleOn) void keepFirstExposure();
          setDoubleOn(!doubleOn);
        }}
        active={doubleOn}
      >
        <Layers2 className="size-4" aria-hidden />
      </ToolButton>

      <ToolButton
        label="Composition grid"
        onClick={() => void update({ gridOverlay: !gridOn })}
        active={gridOn}
      >
        <Grid3x3 className="size-4" aria-hidden />
      </ToolButton>

      <ToolButton label="Level" onClick={() => setLevelOn((on) => !on)} active={levelOn}>
        <SlidersHorizontal className="size-4" aria-hidden />
      </ToolButton>
    </>
  );

  const deck = (
    <>
      {lastCapture && developing ? (
        <Link
          href={`/rolls/${rollId}`}
          className="key grid size-14 shrink-0 place-items-center rounded-[0.625rem]"
          aria-label="Open this roll. It is still developing."
        >
          <Lock className="size-5" aria-hidden />
        </Link>
      ) : lastCapture && lastThumbUrl ? (
        <Link
          href={shootingIntoRoll && rollId ? `/rolls/${rollId}` : "/rolls?tab=camera"}
          className="key size-14 shrink-0 rounded-[0.625rem] p-[5px]"
          aria-label={shootingIntoRoll ? "Open this roll" : "Open your camera photos"}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lastThumbUrl} alt="" className="size-full rounded-[0.375rem] object-cover" />
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="key grid size-14 shrink-0 place-items-center rounded-[0.625rem]"
          aria-label="Import photos from your gallery"
        >
          <ImageDown className="size-5" />
        </button>
      )}

      <div className="flex flex-col items-center gap-2">
        {/* Rendered only where an ultra-wide module actually exists — most
            phones and every laptop have none. */}
        {camera.hasUltraWide ? (
          <button
            type="button"
            onClick={() => void camera.setLens(camera.lens === "ultra" ? "wide" : "ultra")}
            aria-pressed={camera.lens === "ultra"}
            aria-label={
              camera.lens === "ultra"
                ? "Switch to the main lens"
                : "Switch to the ultra-wide lens"
            }
            className="key h-9 rounded-pill px-4 font-mono text-xs uppercase tracking-[0.14em] tabular-nums"
          >
            {camera.lens === "ultra" ? "0.5x" : "1x"}
          </button>
        ) : null}

        <ShutterButton
          onCapture={onShutter}
          countdown={countdown}
          disabled={rollFull}
        />
        {burstReady ? (
          <span className="marking engraved -mb-2 hidden leading-none tall:block">
            Hold for burst
          </span>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => void camera.flip()}
        disabled={!camera.capabilities?.multipleCameras}
        className="key key-round grid size-14 shrink-0 place-items-center rounded-full"
        aria-label="Switch camera"
      >
        <RefreshCcw className="size-5" />
      </button>
    </>
  );

  if (!live) {
    return (
      <CameraBodySurface modelId={activeModelId} className="flex flex-col">
        {/* The header stays before the camera starts: which roll you are about
            to shoot into is exactly the thing you want to check first. */}
        <div
          className="relative flex shrink-0 items-center gap-1 px-3 pb-2"
          style={{ paddingTop: "calc(var(--safe-top) + 0.625rem)" }}
        >
          {header}
        </div>
        <div
          className="bezel mx-4 mt-1 min-h-0 flex-1"
          style={{ marginBottom: "calc(var(--safe-bottom) + 1rem)" }}
        >
          <div className="panel-glass relative grid h-full place-items-center overflow-y-auto rounded-[0.75rem]">
          <PermissionGate
            // Never the primer: the camera opens by itself, so the only states
            // worth showing are "opening" and a genuine failure.
            tone="dark"
            status={camera.status === "error" ? "error" : "starting"}
            error={camera.error}
            onStart={() => void camera.start()}
            onImport={() => fileInputRef.current?.click()}
          />
          </div>
        </div>
        <FileInput inputRef={fileInputRef} onPick={onPickFiles} />
      </CameraBodySurface>
    );
  }

  return (
    <>
      {/* Warm white rather than pure white: it flatters skin, where a flat
          #ffffff makes everyone look like a photocopy. */}
      {flashing ? (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-[100]"
          style={{ background: "#fff6ea" }}
        />
      ) : null}

      <DigicamShell
        model={modelPlate(activeModelId)}
      modelId={activeModelId}
      aspectRatio={frameAspect}
      shotCount={captureCount}
      shotsLeft={shotsLeft}
      dateStamp={dateStamp}
      exposure={doubleOn ? (firstExposure ? 2 : 1) : null}
      burst={bursting}
      busy={busy}
      header={header}
      dial={
        <ProfileDial
          items={models}
          selectedId={activeModelId}
          label="Camera model"
          onSelect={(id) => {
            // The detent under the thumb as the wheel lands on a camera.
            if (hapticsOn) vibrate("tick");
            setModelId(id);
            void update({ defaultFilterId: id });
          }}
        />
      }
      tools={tools}
      deck={deck}
    >
      <div className="size-full" onPointerDown={onViewfinderTap} role="presentation">
        <FilteredPreview
          videoRef={attachVideo}
          adjustments={adjustments}
          mirrored={mirrored}
          aspectRatio={frameAspect}
          livePreview={livePreview}
          ghost={firstExposure}
        >
          <GridOverlay visible={gridOn} />
          <LevelIndicator roll={deviceRoll} />
          <FocusReticle point={focusPoint} />
          <ShutterFlash flashKey={flashKey} />
        </FilteredPreview>
        <FileInput inputRef={fileInputRef} onPick={onPickFiles} />
      </div>
      </DigicamShell>
    </>
  );
}

function FileInput({
  inputRef,
  onPick,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  onPick: (files: FileList | null) => void;
}) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      multiple
      className="sr-only"
      onChange={(event) => {
        onPick(event.target.files);
        // Reset so picking the same file twice still fires a change event.
        event.target.value = "";
      }}
    />
  );
}

function ToolButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      className="key key-led flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-[0.5rem] px-2 min-[380px]:min-w-12 min-[380px]:px-3 font-mono text-[0.6875rem] uppercase tracking-[0.1em]"
    >
      {children}
    </button>
  );
}
