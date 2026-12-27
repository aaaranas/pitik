"use client";

import { ChevronLeft, RefreshCcw, Sparkles } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StripEditor } from "./strip-editor";
import { FilteredPreview } from "@/components/camera/filtered-preview";
import { FilterTray, useReferenceFrame } from "@/components/camera/filter-tray";
import { PermissionGate } from "@/components/camera/permission-gate";
import { ShutterFlash } from "@/components/camera/shutter-button";
import { Button } from "@/components/ui/button";
import { Choice } from "@/components/ui/controls";
import { useToast } from "@/components/providers/toast-provider";
import { useCamera } from "@/hooks/use-camera";
import { useSettings } from "@/hooks/use-store";
import { renderFrame } from "@/lib/camera/capture";
import {
  isMotionSupported,
  type MotionClip,
  type MotionRecording,
  startMotionRecording,
} from "@/lib/camera/motion";
import { waitForFrame } from "@/lib/camera/service";
import { templateAspect } from "@/lib/booth/templates";
import type { BoothTemplate } from "@/lib/booth/types";
import { playShutter, playTick, primeAudio, vibrate } from "@/lib/feedback";
import { composeAdjustments, listFilters } from "@/lib/filters/registry";
import { cn, formatCount } from "@/lib/utils";

/**
 * A booth session, start to strip.
 *
 * The sequence is the product here. Once you press start, the app takes over:
 * it counts you in, fires on its own schedule, and does not stop to ask whether
 * each shot was good. That loss of control is the whole appeal of a real
 * photobooth, and the reason the results are funnier than posed photos.
 */

type Phase = "setup" | "running" | "review";

interface BoothFrame {
  blob: Blob;
  bitmap: ImageBitmap;
}

const INTERVAL_OPTIONS = [3, 5, 8] as const;


export function BoothRunner({ template }: { template: BoothTemplate }) {
  const camera = useCamera({ initialFacing: "user", autoStart: true });
  const { settings } = useSettings();
  const { toast } = useToast();

  const [phase, setPhase] = useState<Phase>("setup");
  const [interval, setIntervalSeconds] = useState<number>(3);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [frames, setFrames] = useState<BoothFrame[]>([]);
  const [flashKey, setFlashKey] = useState(0);
  const [trayOpen, setTrayOpen] = useState(false);
  const [filterId, setFilterId] = useState("booth-classic");
  /** The finished clip of this sequence, once the shoot has ended. */
  const [motion, setMotion] = useState<MotionClip | null>(null);
  /** True while a recorder is actually running, so the indicator never lies. */
  const [recordingActive, setRecordingActive] = useState(false);
  /** True between tapping Start and the countdown beginning. */
  const [preparing, setPreparing] = useState(false);

  /**
   * The in-flight recorder.
   *
   * A ref rather than state: it is a live browser object with a lifetime, not a
   * value to render, and it must be reachable from cleanup paths that run
   * without a re-render.
   */
  const recordingRef = useRef<MotionRecording | null>(null);

  const profileId = settings?.defaultProfileId ?? "everyday";
  const soundOn = settings?.shutterSound !== false;
  const hapticsOn = settings?.haptics !== false;

  const filters = useMemo(() => listFilters(), []);
  const adjustments = useMemo(
    () => composeAdjustments({ profileId, filterId }),
    [filterId, profileId],
  );
  const aspect = useMemo(() => templateAspect(template), [template]);
  // Checked once: whether this browser can record at all decides whether the
  // shoot is advertised as filmed. No promise is made that can't be kept.
  const canRecord = useMemo(() => isMotionSupported(), []);
  // One value for the preview, the strip and the clip. What comes out has to be
  // what was on the screen while people posed.
  const mirrored = camera.facing === "user" && (settings?.mirrorSelfie ?? true);
  const referenceFrame = useReferenceFrame(camera.videoRef, trayOpen && camera.status === "ready");

  /**
   * Every bitmap this session has produced.
   *
   * ImageBitmaps hold real GPU memory that the garbage collector will not
   * reclaim, so the session keeps its own list and closes it on unmount. Kept
   * separate from `frames` state and only ever written from event handlers.
   */
  const bitmapsRef = useRef<ImageBitmap[]>([]);
  useEffect(() => {
    const bitmaps = bitmapsRef.current;
    return () => {
      for (const bitmap of bitmaps) bitmap.close();
    };
  }, []);

  const releaseFrames = useCallback(() => {
    for (const bitmap of bitmapsRef.current) bitmap.close();
    bitmapsRef.current = [];
  }, []);

  /** Abandons any recording in flight. Safe to call when there isn't one. */
  const cancelRecording = useCallback(() => {
    recordingRef.current?.cancel();
    recordingRef.current = null;
    setRecordingActive(false);
  }, []);

  /** Guards async work that resolves after the screen has gone. */
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    // A recorder must never outlive its session — not on unmount, and not when
    // the user leaves the page mid-sequence.
    return () => {
      mountedRef.current = false;
      cancelRecording();
    };
  }, [cancelRecording]);

  /** Kept in a ref so the sequence timer can read the count synchronously. */
  const shotCountRef = useRef(0);
  const attemptsRef = useRef(0);

  const shootOne = useCallback(async () => {
    const video = camera.videoRef.current;
    if (!video) return;
    attemptsRef.current += 1;

    setFlashKey((key) => key + 1);
    if (soundOn) playShutter();
    if (hapticsOn) vibrate("shutter");

    let bitmap: ImageBitmap | null = null;
    try {
      // The booth fires on its own schedule, so the very first shot can land
      // before the preview has decoded a frame. Wait for one rather than
      // burning a slot on the strip.
      if (!(await waitForFrame(video))) {
        throw new Error("The camera didn't send a frame in time.");
      }
      bitmap = await createImageBitmap(video);
      const frame = await renderFrame({
        source: bitmap,
        filterId,
        profileId,
        aspectRatio: aspect,
        mirrored,
      });
      shotCountRef.current += 1;
      bitmapsRef.current.push(frame.bitmap);
      setFrames((current) => [...current, { blob: frame.blob, bitmap: frame.bitmap }]);
    } catch (error) {
      toast("That shot didn't come out.", {
        detail: error instanceof Error ? error.message : undefined,
        tone: "error",
      });
    } finally {
      bitmap?.close();
    }
  }, [aspect, camera.videoRef, filterId, hapticsOn, mirrored, profileId, soundOn, toast]);

  /**
   * The sequence timer.
   *
   * One countdown that fires a shot when it reaches zero and restarts itself
   * until the template is full, rather than a chain of nested timeouts — which
   * is what keeps cancellation (leaving the page mid-run) trivially correct.
   * Every transition happens inside the timer callback, never in the effect
   * body, so a running sequence causes no cascading renders.
   */
  useEffect(() => {
    if (phase !== "running" || countdown === null) return;
    if (countdown > 0) {
      if (soundOn) playTick();
      if (hapticsOn) vibrate("tick");
    }

    let cancelled = false;
    const handle = window.setTimeout(() => {
      if (countdown > 1) {
        setCountdown(countdown - 1);
        return;
      }
      void shootOne().then(async () => {
        if (cancelled) return;
        // Bail out rather than looping forever if the camera keeps handing back
        // unusable frames — the user gets whatever did come out.
        const exhausted = attemptsRef.current >= template.shots + 3;
        if (shotCountRef.current >= template.shots || exhausted) {
          // Finish the clip before switching screens, so the editor never has
          // to render a "preparing…" state for something that takes 20ms.
          const recording = recordingRef.current;
          recordingRef.current = null;
          const result = recording ? await recording.stop() : null;
          if (cancelled) return;
          setRecordingActive(false);
          // The recorder films the camera itself, before the preview turns it round.
          setMotion(result?.ok ? { ...result.clip, flip: mirrored } : null);

          // The shoot was advertised as filmed, so a clip that didn't survive
          // has to say so. Silence here is indistinguishable from the feature
          // being broken.
          if (result && !result.ok) {
            toast(
              result.reason === "too-large"
                ? "That shoot was too long to keep as a clip."
                : "The clip didn't record. Your strip is fine.",
              { detail: "The photos are unaffected.", tone: "error" },
            );
          }

          setPhase("review");
          setCountdown(null);
        } else {
          // Straight back into the countdown, so there's a beat between shots
          // rather than a machine-gun burst nobody can react to.
          setCountdown(interval);
        }
      });
    }, 1000);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [countdown, hapticsOn, interval, mirrored, phase, shootOne, soundOn, template.shots, toast]);

  /** Drops everything from the previous shoot. Shared by start and retake. */
  const clearSession = useCallback(() => {
    releaseFrames();
    cancelRecording();
    setMotion(null);
    setFrames([]);
    shotCountRef.current = 0;
    attemptsRef.current = 0;
  }, [cancelRecording, releaseFrames]);

  /**
   * Begins the shoot.
   *
   * Async because the recorder may need to ask for the microphone, and that
   * prompt has to resolve *before* the countdown starts — a permission dialog
   * appearing over "3… 2… 1…" would eat the first shot.
   */
  const start = useCallback(async () => {
    primeAudio();
    clearSession();
    setPreparing(true);

    // Rolls from the first countdown to the last shot, so the clip contains the
    // waiting and the reacting rather than just the poses. A recorder that
    // refuses to start returns null and the sequence carries on regardless.
    const recording = await startMotionRecording(camera.stream, {
      // The countdown plus roughly a second of capture per shot. Used to pick a
      // bitrate that keeps even a nine-shot sequence inside the storage budget.
      expectedDurationMs: template.shots * (interval + 1) * 1000,
    });

    // The user may have left while the prompt was open; a recorder must never
    // outlive the screen that started it.
    if (!mountedRef.current) {
      recording?.cancel();
      return;
    }

    recordingRef.current = recording;
    setRecordingActive(recording !== null);
    setPreparing(false);
    setPhase("running");
    setCountdown(interval);
  }, [camera.stream, clearSession, interval, template.shots]);

  const retake = useCallback(() => {
    clearSession();
    setPreparing(false);
    setPhase("setup");
    setCountdown(null);
  }, [clearSession]);

  if (phase === "review") {
    return (
      <StripEditor
        template={template}
        frames={frames.map((frame) => frame.bitmap)}
        motion={motion}
        onRetake={retake}
      />
    );
  }

  const live = camera.status === "ready";
  const shotsTaken = frames.length;

  return (
    <div
      className="on-dark flex h-full flex-col bg-cocoa-900 wide:flex-row"
      style={{
        paddingLeft: "env(safe-area-inset-left, 0px)",
        paddingRight: "env(safe-area-inset-right, 0px)",
      }}
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header
          className="flex shrink-0 items-center gap-1 px-2 pb-2"
          style={{ paddingTop: "calc(var(--safe-top) + 0.5rem)" }}
        >
          <Link
            href="/booth"
            className="grid size-11 place-items-center rounded-slab text-cream-50 transition hover:bg-cocoa-800"
            aria-label="Choose a different booth"
          >
            <ChevronLeft className="size-5" />
          </Link>
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate font-display text-base font-extrabold tracking-[-0.02em] text-cream-50">
              {template.name}
            </p>
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.1em] text-cocoa-400">
              {phase === "running"
                ? `Shot ${Math.min(shotsTaken + 1, template.shots)} of ${template.shots}`
                : formatCount(template.shots, "shot")}
            </p>
          </div>
          {/* Being filmed is something you should be able to see, not something
              you find out about afterwards. Shown only while a recorder is in
              flight, so it can never claim a recording that isn't happening. */}
          {recordingActive ? (
            <span className="flex h-11 w-11 items-center justify-center gap-1" role="status">
              <span aria-hidden className="size-3 animate-pulse rounded-pill bg-blush-base" />
              <span className="sr-only">Recording a clip of this shoot</span>
            </span>
          ) : (
            <span className="size-11" aria-hidden />
          )}
        </header>

        <div className="panel-glass relative mx-3 my-1 min-h-0 flex-1 overflow-hidden rounded-[0.875rem] p-2 wide:mb-3">
          {live ? (
            <FilteredPreview
              videoRef={camera.attachVideo}
              adjustments={adjustments}
              mirrored={mirrored}
              aspectRatio={aspect}
              livePreview={settings?.livePreview !== false}
            >
              <ShutterFlash flashKey={flashKey} />
              {phase === "running" && countdown !== null && countdown > 0 ? (
                <div className="absolute inset-0 z-20 grid place-items-center">
                  {/* Cream numeral with a hard ink offset: it has to read from
                      across a room, over whatever the camera is looking at. */}
                  <span
                    key={countdown}
                    className="animate-pop font-display text-[9rem] font-extrabold leading-none tracking-[-0.05em] text-cream-50 [text-shadow:6px_6px_0_var(--color-cocoa-900)] sm:text-[12rem]"
                  >
                    {countdown}
                  </span>
                </div>
              ) : null}
            </FilteredPreview>
          ) : (
            <PermissionGate
              status={camera.status === "error" ? "error" : "starting"}
              error={camera.error}
              onStart={() => void camera.start()}
              tone="dark"
            />
          )}
        </div>
      </div>

      <div
        className="flex shrink-0 flex-col gap-3 px-4 pt-3 wide:w-80 wide:justify-center wide:overflow-y-auto"
        style={{ paddingBottom: "calc(var(--safe-bottom) + 1.25rem)" }}
      >
        {/* Frames captured so far, so the strip visibly fills up as you go. */}
        <div className="flex items-center justify-center gap-2.5">
          {Array.from({ length: template.shots }).map((_, index) => (
            <span
              key={index}
              aria-hidden
              className={cn(
                // Bulbs along the booth, coming on one shot at a time.
                "size-4 rounded-pill transition-shadow duration-300",
                index < shotsTaken
                  ? "lamp [--lamp:#ffd98a]"
                  : "bg-cocoa-800 shadow-[inset_0_1px_2px_rgb(0_0_0/0.7),0_0_0_1px_var(--color-cocoa-600)]",
              )}
            />
          ))}
          <span className="sr-only">
            {shotsTaken} of {template.shots} taken
          </span>
        </div>

        {live && phase === "setup" ? (
          <>
            {trayOpen ? (
              <FilterTray
                filters={filters}
                selectedId={filterId}
                referenceFrame={referenceFrame}
                onSelect={setFilterId}
                className="-mx-4"
              />
            ) : null}

            <div className="flex items-center justify-center gap-2">
              <div
                role="group"
                aria-label="Seconds between shots"
                className="flex items-center gap-2"
              >
                {INTERVAL_OPTIONS.map((option) => (
                  <Choice
                    key={option}
                    tone="dark"
                    selected={interval === option}
                    onClick={() => setIntervalSeconds(option)}
                    className="font-mono"
                  >
                    {option}s
                  </Choice>
                ))}
              </div>
              <span className="h-6 w-0.5 bg-cocoa-600" aria-hidden />
              <Choice
                tone="dark"
                selected={trayOpen}
                onClick={() => setTrayOpen((open) => !open)}
              >
                <Sparkles className="size-4" aria-hidden />
                Look
              </Choice>
            </div>

            {canRecord ? (
              <p className="mx-auto max-w-xs text-balance text-center text-sm leading-snug text-cocoa-400">
                The whole shoot is filmed, with sound — you get a clip as well as the
                strip.
              </p>
            ) : null}

            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => void camera.flip()}
                disabled={!camera.capabilities?.multipleCameras}
                aria-label="Switch camera"
                className="size-14 text-cream-50 hover:bg-cocoa-800 hover:text-cream-50"
              >
                <RefreshCcw className="size-5" />
              </Button>
              {/* Primary CTAs on a light ground are a solid ink block; on this
                  dark ground that fill would vanish into bg-cocoa-900, so this
                  follows the PermissionGate precedent and uses "soft" — a
                  cream block with an ink border reads on either ground. */}
              <Button
                variant="soft"
                size="lg"
                className="flex-1 shadow-[4px_4px_0_var(--color-sky-base)]"
                onClick={() => void start()}
                disabled={preparing}
              >
                {preparing ? "Getting ready…" : "Start the booth"}
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
